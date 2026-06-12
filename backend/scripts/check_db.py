#!/usr/bin/env python3
"""Inspect the v2 database: topics, questions, documents, assignments.

Usage:
    python scripts/check_db.py
"""

import asyncio
import sys

from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker

from app.core.config import get_settings
from app.db.models import Topic, Question, Document, Assignment, AuditLog


async def check_database():
    settings = get_settings()
    engine = create_async_engine(settings.database_url)
    session_factory = async_sessionmaker(engine, class_=AsyncSession)

    async with session_factory() as session:
        topic_count = await session.scalar(select(func.count(Topic.id)))
        question_count = await session.scalar(select(func.count(Question.id)))
        pending_count = await session.scalar(
            select(func.count(Question.id)).where(Question.status == "pending")
        )
        accepted_count = await session.scalar(
            select(func.count(Question.id)).where(Question.status == "accepted")
        )
        rejected_count = await session.scalar(
            select(func.count(Question.id)).where(Question.status == "rejected")
        )
        dup_count = await session.scalar(
            select(func.count(Question.id)).where(Question.duplicate_of_id.isnot(None))
        )
        doc_count = await session.scalar(select(func.count(Document.id)))
        assign_count = await session.scalar(select(func.count(Assignment.id)))
        audit_count = await session.scalar(select(func.count(AuditLog.id)))

        print("=== QuestionGen v2 Database Status ===")
        print(f"Topics:     {topic_count}")
        print(f"Questions:  {question_count}  (pending={pending_count}, accepted={accepted_count}, rejected={rejected_count})")
        print(f"Duplicates: {dup_count}")
        print(f"Documents:  {doc_count}")
        print(f"Assignments:{assign_count}")
        print(f"Audit Logs: {audit_count}")

        if question_count:
            print("\n--- Latest 5 Questions ---")
            result = await session.execute(
                select(Question).order_by(Question.id.desc()).limit(5)
            )
            for q in result.scalars():
                dup = f" [DUP of {q.duplicate_of_id}, score={q.similarity_score}]" if q.duplicate_of_id else ""
                qual = f" quality={q.quality_score:.1f}" if q.quality_score else ""
                print(f"  #{q.id}: {q.question_text[:60]}... [{q.status}]{dup}{qual}")

    await engine.dispose()


if __name__ == "__main__":
    asyncio.run(check_database())
