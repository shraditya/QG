"""Audit log schemas."""

from pydantic import BaseModel

from app.db.models import AuditLog


class AuditLogOut(BaseModel):
    id: int
    timestamp: str
    event_type: str
    question_id: int | None = None
    topic_name_requested: str | None = None
    num_requested: int | None = None
    num_generated_valid: int | None = None
    num_generated_invalid: int | None = None
    llm_source: str | None = None
    details: str | None = None
    document_ids_used: str | None = None

    @classmethod
    def from_model(cls, log: AuditLog) -> "AuditLogOut":
        return cls(
            id=log.id,
            timestamp=log.timestamp.isoformat() + "Z",
            event_type=log.event_type,
            question_id=log.question_id,
            topic_name_requested=log.topic_name_requested,
            num_requested=log.num_requested,
            num_generated_valid=log.num_generated_valid,
            num_generated_invalid=log.num_generated_invalid,
            llm_source=log.llm_source,
            details=log.details,
            document_ids_used=log.document_ids_used,
        )
