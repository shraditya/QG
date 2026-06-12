"""Unit tests for LLM provider routing (local llama.cpp vs NVIDIA cloud)."""

import pytest

from app.core.config import Settings
from app.services.llm import LLMError, build_llm_client


def _settings(**overrides) -> Settings:
    return Settings(_env_file=None, **overrides)


class TestProviderRouting:
    def test_default_is_local(self):
        settings = _settings(llama_base_url="http://gpu:8000/v1", llama_model="gemma")
        client = build_llm_client(settings)
        assert client.model == "gemma"
        assert str(client._client.base_url).startswith("http://gpu:8000/v1")

    def test_nvidia_with_server_key(self):
        settings = _settings(nvidia_api_key="server-key", nvidia_model="z-ai/glm4.7")
        client = build_llm_client(settings, provider="nvidia")
        assert client.model == "z-ai/glm4.7"
        assert "integrate.api.nvidia.com" in str(client._client.base_url)

    def test_nvidia_per_request_key_and_model_override(self):
        """The UI 'Cloud' toggle sends its own key/model with each request."""
        settings = _settings(nvidia_api_key="")
        client = build_llm_client(
            settings, provider="nvidia",
            nvidia_api_key="user-key", nvidia_model="meta/llama-3.3-70b",
        )
        assert client.model == "meta/llama-3.3-70b"
        assert client._client.api_key == "user-key"

    def test_nvidia_without_any_key_fails_loudly(self):
        settings = _settings(nvidia_api_key="")
        with pytest.raises(LLMError, match="no API key"):
            build_llm_client(settings, provider="nvidia")
