"""Question data access. All queries eager-load `topic` for serialization."""

# Lazy annotations: the `list` method below would otherwise shadow the
# builtin `list` in later type annotations within this class body.
from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db.models import Question


class QuestionRepository:
    def __init__(self, session: AsyncSession):
        self.session = session

    async def get(self, question_id: int) -> Question | None:
        stmt = (
            select(Question)
            .options(selectinload(Question.topic))
            .where(Question.id == question_id)
        )
        return (await self.session.execute(stmt)).scalar_one_or_none()

    async def list(
        self,
        topic_id: int | None = None,
        status: str | None = None,
        limit: int | None = None,
    ) -> list[Question]:
        stmt = (
            select(Question)
            .options(selectinload(Question.topic))
            .order_by(Question.id.desc())
        )
        if topic_id is not None:
            stmt = stmt.where(Question.topic_id == topic_id)
        if status is not None:
            stmt = stmt.where(Question.status == status)
        if limit is not None:
            stmt = stmt.limit(limit)
        return list((await self.session.execute(stmt)).scalars().all())

    async def list_by_ids(self, ids: list[int]) -> list[Question]:
        if not ids:
            return []
        stmt = (
            select(Question)
            .options(selectinload(Question.topic))
            .where(Question.id.in_(ids))
        )
        return list((await self.session.execute(stmt)).scalars().all())

    async def list_texts_for_dedup(self, topic_id: int, limit: int) -> list[tuple[int, str, str]]:
        """Recent (id, question_text, correct_answer) for pending+accepted questions."""
        stmt = (
            select(Question.id, Question.question_text, Question.correct_answer)
            .where(
                Question.topic_id == topic_id,
                Question.status.in_(["pending", "accepted"]),
            )
            .order_by(Question.id.desc())
            .limit(limit)
        )
        return [tuple(row) for row in (await self.session.execute(stmt)).all()]

    async def list_for_enhanced_check(self, topic_id: int, limit: int) -> list[dict]:
        """Recent pending+accepted questions as dicts for the 5-metric
        enhanced similarity check (needs options + explanation)."""
        stmt = (
            select(
                Question.id,
                Question.question_text,
                Question.correct_answer,
                Question.explanation,
                Question.options,
            )
            .where(
                Question.topic_id == topic_id,
                Question.status.in_(["pending", "accepted"]),
            )
            .order_by(Question.id.desc())
            .limit(limit)
        )
        return [
            {
                "id": row.id,
                "question_text": row.question_text,
                "correct_answer": row.correct_answer,
                "explanation": row.explanation,
                "options": row.options or [],
            }
            for row in (await self.session.execute(stmt)).all()
        ]

    async def list_flagged_duplicates(self, topic_id: int | None = None) -> list[Question]:
        stmt = (
            select(Question)
            .options(selectinload(Question.topic))
            .where(Question.status == "pending", Question.duplicate_of_id.is_not(None))
            .order_by(Question.id.desc())
        )
        if topic_id is not None:
            stmt = stmt.where(Question.topic_id == topic_id)
        return list((await self.session.execute(stmt)).scalars().all())

    def add(self, question: Question) -> None:
        self.session.add(question)
