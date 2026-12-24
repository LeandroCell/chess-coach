"""Language model provider for explanations: Claude (Anthropic API).

Switched on with CHESS_COACH_EXPLAIN_PROVIDER=claude; unset means no explanations. Claude
credentials come from the environment (ANTHROPIC_API_KEY or an `ant auth login` profile);
the API key belongs in backend/.env, never in the repo.
"""

import os
from collections.abc import Iterator
from dataclasses import dataclass
from typing import Protocol

import anthropic

# The smallest model: two short sentences from given facts cost well under a cent each
# (Opus about 1 cent). Another model with CHESS_COACH_CLAUDE_MODEL.
CLAUDE_MODEL = "claude-haiku-5-5"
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


def stream_answer(provider: Provider, system: str, prompt: str) -> Iterator[str]:
    """The answer in pieces: streamed where the provider can, else in one piece (Claude
    answers quickly with effort low)."""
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
    if choice:
        raise ProviderUnavailable(f"unknown CHESS_COACH_EXPLAIN_PROVIDER: {choice}")
    raise ProviderUnavailable("No language model configured (CHESS_COACH_EXPLAIN_PROVIDER=claude)")
