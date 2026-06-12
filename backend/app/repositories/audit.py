"""Audit log data access."""

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import AuditLog


class AuditLogRepository:
    def __init__(self, session: AsyncSession):
        self.session = session

    async def list(
        self,
        event_type: str | None = None,
        question_id: int | None = None,
        limit: int = 500,
    ) -> list[AuditLog]:
        stmt = select(AuditLog).order_by(AuditLog.timestamp.desc()).limit(limit)
        if event_type:
            stmt = stmt.where(AuditLog.event_type == event_type)
        if question_id is not None:
            stmt = stmt.where(AuditLog.question_id == question_id)
        return list((await self.session.execute(stmt)).scalars().all())

    def add(self, log: AuditLog) -> None:
        self.session.add(log)
