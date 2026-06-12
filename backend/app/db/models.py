"""SQLAlchemy ORM models (PostgreSQL).

Differences from the legacy SQLite schema:
- JSON payloads (options, sub_tags, key_concepts, quality_scores) are native
  JSONB columns instead of TEXT + json.dumps round-trips.
- Frequently filtered columns carry real indexes (status, topic_id+status,
  audit timestamp/event_type) so list endpoints don't table-scan.
- Documents store their extracted text so content reads don't re-parse files.
"""

from datetime import UTC, datetime

from sqlalchemy import (
    JSON,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base

# JSONB on PostgreSQL, plain JSON elsewhere (keeps unit tests on SQLite working).
JsonCol = JSON().with_variant(JSONB(), "postgresql")


def utcnow() -> datetime:
    return datetime.now(UTC).replace(tzinfo=None)


class Topic(Base):
    __tablename__ = "topic"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(150), unique=True, nullable=False)

    questions: Mapped[list["Question"]] = relationship(
        back_populates="topic", cascade="all, delete-orphan"
    )


class Question(Base):
    __tablename__ = "question"
    __table_args__ = (
        CheckConstraint("status IN ('pending', 'accepted', 'rejected')", name="ck_question_status"),
        Index("ix_question_topic_status", "topic_id", "status"),
        Index("ix_question_status", "status"),
        Index("ix_question_duplicate_of", "duplicate_of_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    topic_id: Mapped[int] = mapped_column(ForeignKey("topic.id"), nullable=False)
    question_text: Mapped[str] = mapped_column(Text, nullable=False)
    options: Mapped[list] = mapped_column(JsonCol, nullable=False)
    correct_answer: Mapped[str] = mapped_column(String(500), nullable=False)
    explanation: Mapped[str] = mapped_column(Text, nullable=False)
    llm_source: Mapped[str] = mapped_column(String(50), nullable=False, default="local")
    generated_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=utcnow)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="pending")

    tags: Mapped[list] = mapped_column(JsonCol, nullable=False, default=list)
    main_tag: Mapped[str | None] = mapped_column(String(100))
    sub_tags: Mapped[list] = mapped_column(JsonCol, nullable=False, default=list)
    difficulty: Mapped[str | None] = mapped_column(String(50))
    bloom_category: Mapped[str | None] = mapped_column(String(100))
    key_concepts: Mapped[list] = mapped_column(JsonCol, nullable=False, default=list)

    quality_score: Mapped[float | None] = mapped_column(Float)
    quality_scores: Mapped[dict | None] = mapped_column(JsonCol)
    quality_decision: Mapped[str | None] = mapped_column(String(20))

    diagram_type: Mapped[str | None] = mapped_column(String(20))
    diagram_code: Mapped[str | None] = mapped_column(Text)
    category: Mapped[str | None] = mapped_column(String(50))

    duplicate_of_id: Mapped[int | None] = mapped_column(Integer)
    similarity_score: Mapped[float | None] = mapped_column(Float)

    topic: Mapped[Topic] = relationship(back_populates="questions")


class AuditLog(Base):
    __tablename__ = "audit_log"
    __table_args__ = (
        Index("ix_audit_log_event_type", "event_type"),
        Index("ix_audit_log_timestamp", "timestamp"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    timestamp: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=utcnow)
    event_type: Mapped[str] = mapped_column(String(50), nullable=False)

    topic_name_requested: Mapped[str | None] = mapped_column(String(150))
    num_requested: Mapped[int | None] = mapped_column(Integer)
    num_generated_valid: Mapped[int | None] = mapped_column(Integer)
    num_generated_invalid: Mapped[int | None] = mapped_column(Integer)
    llm_source: Mapped[str | None] = mapped_column(String(50))
    document_ids_used: Mapped[str | None] = mapped_column(String(500))
    question_id: Mapped[int | None] = mapped_column(ForeignKey("question.id"))
    details: Mapped[str | None] = mapped_column(Text)


class Document(Base):
    __tablename__ = "document"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    stored_filename: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    filepath_relative: Mapped[str] = mapped_column(String(512), nullable=False)
    mimetype: Mapped[str | None] = mapped_column(String(100))
    uploaded_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=utcnow)
    topic_id: Mapped[int | None] = mapped_column(ForeignKey("topic.id"))
    extraction_error: Mapped[str | None] = mapped_column(String(500))
    extracted_text: Mapped[str | None] = mapped_column(Text)


class QuestionGlamsMapping(Base):
    """Tracks which questions were imported into which GLAMS categories,
    preventing redundant re-imports."""

    __tablename__ = "question_glams_mapping"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    question_id: Mapped[int] = mapped_column(ForeignKey("question.id"), nullable=False)
    glams_category_id: Mapped[str] = mapped_column(String(100), nullable=False)
    glams_category_name: Mapped[str | None] = mapped_column(String(200))
    imported_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=utcnow)


class Assignment(Base):
    __tablename__ = "assignment"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    topic: Mapped[str] = mapped_column(String(300), nullable=False)
    summary: Mapped[str | None] = mapped_column(Text)
    total_estimated_time: Mapped[str | None] = mapped_column(String(100))
    total_hours: Mapped[float | None] = mapped_column(Float)
    questions: Mapped[list] = mapped_column(JsonCol, nullable=False, default=list)
    subtopics: Mapped[list] = mapped_column(JsonCol, nullable=False, default=list)
    stats: Mapped[dict] = mapped_column(JsonCol, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=utcnow)
