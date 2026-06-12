"""Question request/response schemas.

`QuestionOut` mirrors the legacy Flask `Question.to_dict()` field-for-field so
the existing React frontend works unchanged against this backend.
"""

from datetime import datetime

from pydantic import BaseModel, Field, model_validator

from app.db.models import Question


class QuestionOut(BaseModel):
    id: int
    topic_id: int
    topic_name: str | None = None
    question_text: str
    options: list[str]
    tags: list[str] = []
    correct_answer: str
    explanation: str
    llm_source: str
    generated_at: str
    status: str
    duplicate_of_id: int | None = None
    similarity_score: float | None = None
    quality_score: float | None = None
    quality_scores: dict | None = None
    quality_decision: str | None = None
    main_tag: str | None = None
    sub_tags: list[str] = []
    difficulty: str | None = None
    bloom_category: str | None = None
    bloom_level: str | None = None  # legacy alias of bloom_category
    key_concepts: list[str] = []
    diagram_type: str | None = None
    diagram_code: str | None = None
    category: str | None = None

    @classmethod
    def from_model(cls, question: Question) -> "QuestionOut":
        """Serialize an ORM question. Requires `question.topic` to be loaded."""
        return cls(
            id=question.id,
            topic_id=question.topic_id,
            topic_name=question.topic.name if question.topic else None,
            question_text=question.question_text,
            options=question.options or [],
            tags=question.tags or [],
            correct_answer=question.correct_answer,
            explanation=question.explanation,
            llm_source=question.llm_source,
            generated_at=_iso_z(question.generated_at),
            status=question.status,
            duplicate_of_id=question.duplicate_of_id,
            similarity_score=question.similarity_score,
            quality_score=question.quality_score,
            quality_scores=question.quality_scores,
            quality_decision=question.quality_decision,
            main_tag=question.main_tag,
            sub_tags=question.sub_tags or [],
            difficulty=question.difficulty,
            bloom_category=question.bloom_category,
            bloom_level=question.bloom_category,
            key_concepts=question.key_concepts or [],
            diagram_type=question.diagram_type,
            diagram_code=question.diagram_code,
            category=question.category,
        )


class QuestionContentUpdate(BaseModel):
    options: list[str] = Field(min_length=2)
    correct_answer: str

    @model_validator(mode="after")
    def answer_must_be_an_option(self) -> "QuestionContentUpdate":
        if self.correct_answer not in self.options:
            raise ValueError("correct_answer must be one of the options")
        return self


class QuestionTagsUpdate(BaseModel):
    tags: list[str]


class QuestionActionResponse(BaseModel):
    message: str
    question: QuestionOut


class SimilarityCheckRequest(BaseModel):
    topic_id: int
    threshold: float = Field(default=0.80, ge=0.0, le=1.0)
    save_to_db: bool = True


class DuplicatePair(BaseModel):
    duplicate_question: QuestionOut
    original_question: QuestionOut
    similarity_score: float
    similarity_level: str  # HIGH / MEDIUM / LOW


class DuplicatesResponse(BaseModel):
    count: int
    duplicates: list[DuplicatePair]


def _iso_z(dt: datetime) -> str:
    """Naive-UTC datetime → ISO string with Z suffix (legacy API format)."""
    return dt.isoformat() + "Z"
