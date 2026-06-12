"""Generation, decomposition, and progress schemas."""

from pydantic import BaseModel, Field

from app.schemas.question import QuestionOut


class GenerateRequest(BaseModel):
    topic: str = Field(min_length=1, max_length=150)
    details: str = ""
    document_ids: list[int] = []
    num_options: int = Field(default=4, ge=2, le=6)
    num_questions: int = Field(default=5, ge=1, le=100)
    session_id: str | None = None
    override_context: str | None = None
    strict_document_only: bool = False
    llm_provider: str = "local"  # local | nvidia | mistral
    nvidia_api_key: str | None = None
    nvidia_model: str | None = None
    mistral_api_key: str | None = None
    mistral_model: str | None = None
    subtopics: list[str] = []
    mcq_styles: list[str] = []
    single_word_options: bool = False
    difficulty: str | None = None


class GenerateResponse(BaseModel):
    message: str
    audit_log_id: int
    generated_questions: list[QuestionOut]
    warning: str | None = None


class DiagramGenerateRequest(BaseModel):
    topic: str = Field(min_length=1, max_length=150)
    num_questions: int = Field(default=4, ge=1, le=20)
    details: str = ""
    styles: list[str] = []
    categories: list[str] = []
    llm_provider: str = "local"
    nvidia_api_key: str | None = None
    nvidia_model: str | None = None
    mistral_api_key: str | None = None
    mistral_model: str | None = None


class DiagramGenerateResponse(BaseModel):
    message: str
    generated_questions: list[QuestionOut]
    warning: str | None = None


class PipelineStats(BaseModel):
    total_generated: int
    target: int
    average_quality: float
    style_distribution: dict[str, int] = {}
    difficulty_distribution: dict[str, int] = {}


class PipelineGenerateResponse(BaseModel):
    message: str
    generated_questions: list[QuestionOut]
    pipeline_stats: PipelineStats


class PipelineProgress(BaseModel):
    accepted: int = 0
    target: int = 0
    subtopic: str = ""
    plans_remaining: int = 0
    phase: str = ""
    done: bool = False


class DecomposeRequest(BaseModel):
    topic: str = Field(min_length=1, max_length=150)
    num_subtopics: int = Field(default=8, ge=2, le=60)
    details: str = ""
    document_ids: list[int] = []
    strict_document_only: bool = False
    llm_provider: str = "local"
    nvidia_api_key: str | None = None
    nvidia_model: str | None = None
    mistral_api_key: str | None = None
    mistral_model: str | None = None


class DecomposeResponse(BaseModel):
    subtopics: list[str]
    error: str | None = None


class MCQStyle(BaseModel):
    value: str
    label: str
