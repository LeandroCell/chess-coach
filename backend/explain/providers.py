"""Language model providers for explanations: Claude (Anthropic API) or a local Ollama model.

Chosen with CHESS_COACH_EXPLAIN_PROVIDER (claude / ollama); unset means no explanations.
Claude credentials come from the environment (ANTHROPIC_API_KEY or an `ant auth login`
profile); the API key belongs in backend/.env, never in the repo.

Ollama does not have to run all the time: when it is not reachable on this machine, the
backend starts `ollama serve` itself (hidden, CHESS_COACH_OLLAMA_AUTOSTART=0 turns this off)
and asks Ollama to unload the model 30 minutes after the last answer
(CHESS_COACH_OLLAMA_KEEP_ALIVE): loading takes 7-15 s, so with a shorter time almost every
explanation would wait for it (issue #93); "0" frees the graphics memory at once.
"""

import json
import logging
import os
import shutil
import subprocess
import sys
import threading
import time
from collections.abc import Callable, Iterator
from dataclasses import dataclass
from pathlib import Path
from typing import Protocol
from urllib.parse import urlparse

import anthropic
import httpx2

log = logging.getLogger(__name__)

# The smallest model: two short sentences from given facts cost well under a cent each
# (Opus about 1 cent). Another model with CHESS_COACH_CLAUDE_MODEL.
CLAUDE_MODEL = "claude-haiku-5-5"
OLLAMA_URL = "http://localhost:11434"
OLLAMA_KEEP_ALIVE = "30m"
OLLAMA_START_SECONDS = 30.0
TIMEOUT_SECONDS = 120.0


class ProviderUnavailable(RuntimeError):
    """No provider configured, or the provider could not answer."""


class Provider(Protocol):
    name: str
    model: str

    def complete(self, system: str, prompt: str) -> str: ...


@dataclass
class ClaudeProvider:
    model: str = CLAUDE_MODEL
    name: str = "claude"
    client: anthropic.Anthropic | None = None

    def complete(self, system: str, prompt: str) -> str:
        client = self.client or anthropic.Anthropic(timeout=TIMEOUT_SECONDS)
        try:
            request = {
                "model": self.model,
                "max_tokens": 16000,
                "system": system,
                "messages": [{"role": "user", "content": prompt}],
                # A short explanation from given facts: little thinking needed.
                "output_config": {"effort": "low"},
            }
            if has_server_fallback(self.model):
                # If the model declines, the API retries on a fallback model in the same call.
                response = client.beta.messages.create(
                    **request, betas=["server-side-fallback-2026-07-01"], fallbacks="default"
                )
            else:
                response = client.messages.create(**request)
        except anthropic.AuthenticationError as error:
            raise ProviderUnavailable(
                "Claude: no valid credentials (ANTHROPIC_API_KEY in backend/.env)"
            ) from error
        except anthropic.RateLimitError as error:
            raise ProviderUnavailable("Claude: rate limit reached, try again later") from error
        except anthropic.APIStatusError as error:
            raise ProviderUnavailable(f"Claude: API error {error.status_code}") from error
        except anthropic.APIConnectionError as error:
            raise ProviderUnavailable("Claude: API not reachable") from error
        if response.stop_reason == "refusal":
            raise ProviderUnavailable("Claude declined to answer")
        text = "".join(block.text for block in response.content if block.type == "text")
        if not text.strip():
            raise ProviderUnavailable("Claude returned no text")
        return text.strip()


def has_server_fallback(model: str) -> bool:
    """Haiku has no server-side fallback on a refusal; the larger models do."""
    return not model.startswith("claude-haiku")


def find_ollama() -> str | None:
    """Path of the Ollama program: CHESS_COACH_OLLAMA_PATH, PATH, or the Windows default."""
    configured = os.environ.get("CHESS_COACH_OLLAMA_PATH", "").strip()
    if configured:
        return configured
    found = shutil.which("ollama")
    if found:
        return found
    local = os.environ.get("LOCALAPPDATA")
    if local:
        default = Path(local) / "Programs" / "Ollama" / "ollama.exe"
        if default.is_file():
            return str(default)
    return None


def is_local(url: str) -> bool:
    return urlparse(url).hostname in {"localhost", "127.0.0.1", "::1"}


def ollama_running(url: str) -> bool:
    try:
        return httpx2.get(f"{url.rstrip('/')}/api/version", timeout=2.0).is_success
    except httpx2.HTTPError:
        return False


_start_lock = threading.Lock()


def start_ollama(url: str, wait_seconds: float = OLLAMA_START_SECONDS) -> bool:
    """Start `ollama serve` in the background and wait until it answers.

    Only for an Ollama on this machine. Returns False if the program is missing or does not
    come up in time. The server keeps running afterwards; it is light when no model is loaded.
    """
    executable = find_ollama()
    if not executable or not is_local(url):
        return False
    with _start_lock:  # two explanations at once must not start two servers
        if ollama_running(url):
            return True
        env = dict(os.environ)
        port = urlparse(url).port
        if port:
            env.setdefault("OLLAMA_HOST", f"127.0.0.1:{port}")
        options: dict = {}
        if sys.platform == "win32":
            # No console window, and not stopped together with the backend's console.
            options["creationflags"] = (
                subprocess.CREATE_NO_WINDOW | subprocess.CREATE_NEW_PROCESS_GROUP
            )
        else:
            options["start_new_session"] = True
        subprocess.Popen(
            [executable, "serve"],
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            env=env,
            **options,
        )
        deadline = time.monotonic() + wait_seconds
        while time.monotonic() < deadline:
            if ollama_running(url):
                return True
            time.sleep(0.5)
    return False


def keep_alive_value(text: str) -> str | int:
    """Ollama takes a duration with unit as text, but plain seconds only as a number: the
    text "-1" fails with "missing unit in duration" (issue #93)."""
    text = text.strip()
    try:
        return int(text)
    except ValueError:
        return text


@dataclass
class OllamaProvider:
    model: str
    url: str = OLLAMA_URL
    name: str = "ollama"
    http: httpx2.Client | None = None
    # How long Ollama keeps the model in graphics memory after an answer: a duration with
    # unit ("30m", "-1m" = for good) or plain seconds ("0" = at once, "-1" = for good).
    keep_alive: str = OLLAMA_KEEP_ALIVE
    # Called when Ollama is not reachable; returns True once it runs (None = never start it).
    starter: Callable[[str], bool] | None = None

    def warm_up(self) -> None:
        """Load the model now (an empty prompt only loads it), starting Ollama if needed,
        so the next explanation does not wait 7-15 s for it (issue #93). Never raises."""
        http = self.http or httpx2.Client(timeout=TIMEOUT_SECONDS)
        body = {"model": self.model, "keep_alive": keep_alive_value(self.keep_alive)}
        endpoint = f"{self.url.rstrip('/')}/api/generate"
        try:
            try:
                http.post(endpoint, json=body).raise_for_status()
            except httpx2.ConnectError:
                if self.starter and self.starter(self.url):
                    http.post(endpoint, json=body).raise_for_status()
        except httpx2.HTTPError as error:
            log.info("warming up Ollama failed: %s", error)

    def _body(self, system: str, prompt: str, stream: bool) -> dict:
        return {
            "model": self.model,
            "messages": [
                {"role": "system", "content": system},
                {"role": "user", "content": prompt},
            ],
            "stream": stream,
            # Thinking models (e.g. qwen3) otherwise think before every answer: 1.2 s instead
            # of about 17 s per explanation (measured in issue #93).
            "think": False,
            "keep_alive": keep_alive_value(self.keep_alive),
            "options": {"temperature": 0.3},
        }

    def stream(self, system: str, prompt: str) -> Iterator[str]:
        """The answer in pieces as Ollama writes it (one JSON object per line)."""
        http = self.http or httpx2.Client(timeout=TIMEOUT_SECONDS)
        body = self._body(system, prompt, stream=True)
        endpoint = f"{self.url.rstrip('/')}/api/chat"
        if self.starter and not _reachable(http, self.url) and not self.starter(self.url):
            raise ProviderUnavailable(f"Ollama not reachable at {self.url}")
        wrote = False
        try:
            with http.stream("POST", endpoint, json=body) as response:
                response.raise_for_status()
                for line in response.iter_lines():
                    if not line.strip():
                        continue
                    piece = json.loads(line).get("message", {}).get("content", "")
                    if piece:
                        wrote = True
                        yield piece
        except httpx2.HTTPError as error:
            raise ProviderUnavailable(f"Ollama not reachable at {self.url}: {error}") from error
        except (AttributeError, TypeError, ValueError) as error:
            raise ProviderUnavailable("Ollama returned an unexpected answer") from error
        if not wrote:
            raise ProviderUnavailable("Ollama returned no text")

    def complete(self, system: str, prompt: str) -> str:
        http = self.http or httpx2.Client(timeout=TIMEOUT_SECONDS)
        body = self._body(system, prompt, stream=False)
        endpoint = f"{self.url.rstrip('/')}/api/chat"
        try:
            try:
                response = http.post(endpoint, json=body)
            except httpx2.ConnectError:
                if not (self.starter and self.starter(self.url)):
                    raise
                response = http.post(endpoint, json=body)
            response.raise_for_status()
            text = response.json()["message"]["content"]
        except httpx2.HTTPError as error:
            raise ProviderUnavailable(f"Ollama not reachable at {self.url}: {error}") from error
        except (KeyError, TypeError, ValueError) as error:
            raise ProviderUnavailable("Ollama returned an unexpected answer") from error
        if not text.strip():
            raise ProviderUnavailable("Ollama returned no text")
        return text.strip()


def _reachable(http: httpx2.Client, url: str) -> bool:
    try:
        http.get(url.rstrip("/") + "/api/version")
    except httpx2.HTTPError:
        return False
    return True


def stream_answer(provider: Provider, system: str, prompt: str) -> Iterator[str]:
    """The answer in pieces: streamed where the provider can (Ollama), else in one piece
    (Claude answers quickly with effort low)."""
    stream = getattr(provider, "stream", None)
    if stream is not None:
        yield from stream(system, prompt)
    else:
        yield provider.complete(system, prompt)


def configured_provider() -> Provider:
    """The provider from the environment; raises ProviderUnavailable when none is set."""
    choice = os.environ.get("CHESS_COACH_EXPLAIN_PROVIDER", "").strip().lower()
    if choice == "claude":
        return ClaudeProvider(model=os.environ.get("CHESS_COACH_CLAUDE_MODEL") or CLAUDE_MODEL)
    if choice == "ollama":
        model = os.environ.get("CHESS_COACH_OLLAMA_MODEL", "").strip()
        if not model:
            raise ProviderUnavailable("CHESS_COACH_OLLAMA_MODEL is not set")
        autostart = os.environ.get("CHESS_COACH_OLLAMA_AUTOSTART", "1").strip() != "0"
        return OllamaProvider(
            model=model,
            url=os.environ.get("OLLAMA_URL") or OLLAMA_URL,
            keep_alive=os.environ.get("CHESS_COACH_OLLAMA_KEEP_ALIVE") or OLLAMA_KEEP_ALIVE,
            starter=start_ollama if autostart else None,
        )
    if choice:
        raise ProviderUnavailable(f"unknown CHESS_COACH_EXPLAIN_PROVIDER: {choice}")
    raise ProviderUnavailable(
        "No language model configured (CHESS_COACH_EXPLAIN_PROVIDER=claude or ollama)"
    )
