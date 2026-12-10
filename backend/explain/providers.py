"""Language model providers for explanations: Claude (Anthropic API) or a local Ollama model.

Chosen with CHESS_COACH_EXPLAIN_PROVIDER (claude / ollama); unset means no explanations.
Claude credentials come from the environment (ANTHROPIC_API_KEY or an `ant auth login`
profile); the API key belongs in backend/.env, never in the repo.
"""

import os
from dataclasses import dataclass
from typing import Protocol

import anthropic
import httpx2

CLAUDE_MODEL = "claude-opus-5-5"
OLLAMA_URL = "http://localhost:11434"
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
            response = client.beta.messages.create(
                model=self.model,
                max_tokens=16000,
                system=system,
                messages=[{"role": "user", "content": prompt}],
                # A short explanation from given facts: little thinking needed.
                output_config={"effort": "low"},
                # If the model declines, the API retries on a fallback model in the same call.
                betas=["server-side-fallback-2026-07-01"],
                fallbacks="default",
            )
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


@dataclass
class OllamaProvider:
    model: str
    url: str = OLLAMA_URL
    name: str = "ollama"
    http: httpx2.Client | None = None

    def complete(self, system: str, prompt: str) -> str:
        http = self.http or httpx2.Client(timeout=TIMEOUT_SECONDS)
        body = {
            "model": self.model,
            "messages": [
                {"role": "system", "content": system},
                {"role": "user", "content": prompt},
            ],
            "stream": False,
            "options": {"temperature": 0.3},
        }
        try:
            response = http.post(f"{self.url.rstrip('/')}/api/chat", json=body)
            response.raise_for_status()
            text = response.json()["message"]["content"]
        except httpx2.HTTPError as error:
            raise ProviderUnavailable(f"Ollama not reachable at {self.url}: {error}") from error
        except (KeyError, TypeError, ValueError) as error:
            raise ProviderUnavailable("Ollama returned an unexpected answer") from error
        if not text.strip():
            raise ProviderUnavailable("Ollama returned no text")
        return text.strip()


def configured_provider() -> Provider:
    """The provider from the environment; raises ProviderUnavailable when none is set."""
    choice = os.environ.get("CHESS_COACH_EXPLAIN_PROVIDER", "").strip().lower()
    if choice == "claude":
        return ClaudeProvider(model=os.environ.get("CHESS_COACH_CLAUDE_MODEL") or CLAUDE_MODEL)
    if choice == "ollama":
        model = os.environ.get("CHESS_COACH_OLLAMA_MODEL", "").strip()
        if not model:
            raise ProviderUnavailable("CHESS_COACH_OLLAMA_MODEL is not set")
        return OllamaProvider(model=model, url=os.environ.get("OLLAMA_URL") or OLLAMA_URL)
    if choice:
        raise ProviderUnavailable(f"unknown CHESS_COACH_EXPLAIN_PROVIDER: {choice}")
    raise ProviderUnavailable(
        "No language model configured (CHESS_COACH_EXPLAIN_PROVIDER=claude or ollama)"
    )
