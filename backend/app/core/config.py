"""Application settings, loaded from environment variables.

Every tunable lives here so deployments are configured purely through the
environment (docker-compose, CI, .env) — never by editing code.
"""

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # --- Server ---
    app_name: str = "QuestionGen API"
    backend_port: int = 8501
    cors_origins: list[str] = ["*"]

    # --- Database ---
    database_url: str = "postgresql+asyncpg://questiongen:questiongen@localhost:5432/questiongen"

    # --- Local LLM (llama.cpp / MLX, OpenAI-compatible) ---
    llama_base_url: str = "http://127.0.0.1:8503/v1"
    llama_model: str = "gemma-4-12B-it-Q4_K_M"
    llama_api_key: str = "not-needed"

    # --- NVIDIA NIM (cloud fallback, OpenAI-compatible) ---
    nvidia_base_url: str = "https://integrate.api.nvidia.com/v1"
    nvidia_api_key: str = ""
    nvidia_model: str = "z-ai/glm4.7"

    # --- Mistral AI (optional cloud provider, OpenAI-compatible) ---
    mistral_base_url: str = "https://api.mistral.ai/v1"
    mistral_api_key: str = ""
    mistral_model: str = "ministral-3b-latest"
    mistral_provider: str = "mistral"

    # --- Groq (auto-tagging + image OCR; both optional) ---
    groq_base_url: str = "https://api.groq.com/openai/v1"
    groq_api_key: str = ""
    groq_tagging_model: str = "llama-3.3-70b-versatile"
    groq_vision_model: str = "meta-llama/llama-4-scout-17b-16e-instruct"

    # --- Similarity backend: "lexical" (default, no ML deps) or "embedding"
    # (sentence-transformers; install requirements-ml.txt) ---
    similarity_backend: str = "lexical"
    embedding_model_path: str = "all-MiniLM-L6-v2"

    # --- GLAMS integration (optional external question bank) ---
    glams_question_bank_base_url: str = "http://question_bank:8080"
    glams_auth_base_url: str = "http://authentication:8083"
    glams_service_key: str = ""

    # --- Generation tuning ---
    mcq_batch_size: int = 5
    mcq_token_overhead: int = 500
    mcq_tokens_per_question: int = 250
    mcq_max_tokens_cap: int = 8000
    generation_temperature: float = 0.7
    llm_timeout_seconds: float = 300.0
    max_concurrent_llm_calls: int = 4

    # --- Deduplication ---
    dedup_threshold: float = 0.85
    duplicate_flag_threshold: float = 0.80
    existing_questions_context_limit: int = 200

    # --- Quality Scoring ---
    quality_scoring_enabled: bool = True
    quality_score_minimum: float = 50.0

    # --- Diagram Generation ---
    diagram_max_attempts: int = 3
    diagram_categories: list[str] = ["Code", "Flowchart", "Wireframe", "Database"]

    # --- Uploads ---
    upload_dir: Path = Path("uploads")
    max_upload_mb: int = 50
    allowed_upload_extensions: frozenset[str] = frozenset(
        {".pdf", ".txt", ".md", ".jpg", ".jpeg", ".png"}
    )

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_mb * 1024 * 1024


@lru_cache
def get_settings() -> Settings:
    return Settings()
