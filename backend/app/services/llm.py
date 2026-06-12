"""LLM clients.

Supported providers (local llama.cpp/MLX, NVIDIA NIM, and Mistral AI) all
expose OpenAI-compatible chat completion APIs, so one client class covers
all three — they differ only in base URL, key, and model name.
"""

import logging

from openai import APIConnectionError, APITimeoutError, AsyncOpenAI

from app.core.config import Settings

logger = logging.getLogger(__name__)


class LLMError(Exception):
    """Raised when the LLM cannot be reached or returns an unusable response."""


class ChatCompletionClient:
    def __init__(self, base_url: str, api_key: str, model: str, timeout: float):
        self.model = model
        self._client = AsyncOpenAI(base_url=base_url, api_key=api_key, timeout=timeout)

    async def complete(
        self,
        prompt: str,
        max_tokens: int,
        temperature: float = 0.7,
    ) -> str:
        try:
            response = await self._client.chat.completions.create(
                model=self.model,
                messages=[{"role": "user", "content": prompt}],
                temperature=temperature,
                max_tokens=max_tokens,
                top_p=0.9,
            )
        except (APIConnectionError, APITimeoutError) as exc:
            raise LLMError(f"LLM server unreachable ({self.model}): {exc}") from exc
        except Exception as exc:  # provider-specific errors (rate limits, auth, …)
            raise LLMError(f"LLM call failed ({self.model}): {exc}") from exc

        message = response.choices[0].message
        # Some served models (e.g. Phi-3 reasoning builds) put output in
        # reasoning_content instead of content.
        text = message.content or getattr(message, "reasoning_content", None) or ""
        if not text.strip():
            raise LLMError(f"LLM returned an empty response ({self.model})")
        return text


def build_llm_client(
    settings: Settings,
    provider: str = "local",
    nvidia_api_key: str | None = None,
    nvidia_model: str | None = None,
    mistral_api_key: str | None = None,
    mistral_model: str | None = None,
) -> ChatCompletionClient:
    """Create a client for the requested provider.

    NVIDIA and Mistral credentials may be supplied per-request (the frontend
    settings page lets users paste their own key), falling back to server
    configuration.
    """
    if provider == "nvidia":
        api_key = nvidia_api_key or settings.nvidia_api_key
        if not api_key:
            raise LLMError("NVIDIA provider selected but no API key configured")
        return ChatCompletionClient(
            base_url=settings.nvidia_base_url,
            api_key=api_key,
            model=nvidia_model or settings.nvidia_model,
            timeout=settings.llm_timeout_seconds,
        )
    if provider == "mistral":
        api_key = mistral_api_key or settings.mistral_api_key
        if not api_key:
            raise LLMError("Mistral provider selected but no API key configured")
        return ChatCompletionClient(
            base_url=settings.mistral_base_url,
            api_key=api_key,
            model=mistral_model or settings.mistral_model,
            timeout=settings.llm_timeout_seconds,
        )
    return ChatCompletionClient(
        base_url=settings.llama_base_url,
        api_key=settings.llama_api_key,
        model=settings.llama_model,
        timeout=settings.llm_timeout_seconds,
    )
