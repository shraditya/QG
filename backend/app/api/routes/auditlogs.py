"""Audit log endpoints."""

from fastapi import APIRouter

from app.api.deps import DbSession
from app.repositories.audit import AuditLogRepository
from app.schemas.audit import AuditLogOut

router = APIRouter(tags=["audit"])


@router.get("/auditlogs", response_model=list[AuditLogOut])
async def list_audit_logs(
    session: DbSession,
    event_type: str | None = None,
    question_id: int | None = None,
) -> list[AuditLogOut]:
    logs = await AuditLogRepository(session).list(event_type=event_type, question_id=question_id)
    return [AuditLogOut.from_model(log) for log in logs]
