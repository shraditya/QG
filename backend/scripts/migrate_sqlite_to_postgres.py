"""One-time data migration: legacy SQLite (Flask app) -> PostgreSQL (v2).

Reads the legacy schema directly (TEXT columns holding JSON) and writes
native JSONB rows. Idempotent: skips tables that already contain rows.

Usage:
    python scripts/migrate_sqlite_to_postgres.py \
        --sqlite /path/to/instance/app.db \
        --postgres postgresql+asyncpg://questiongen:questiongen@localhost:5432/questiongen
"""

import argparse
import asyncio
import json
import sqlite3
import sys
from datetime import datetime
from pathlib import Path

from sqlalchemy import func, select, text
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.db.models import AuditLog, Document, Question, Topic  # noqa: E402


def _json_list(raw: str | None) -> list:
    try:
        parsed = json.loads(raw) if raw else []
        return parsed if isinstance(parsed, list) else []
    except (json.JSONDecodeError, TypeError):
        return []


def _json_dict(raw: str | None) -> dict | None:
    try:
        parsed = json.loads(raw) if raw else None
        return parsed if isinstance(parsed, dict) else None
    except (json.JSONDecodeError, TypeError):
        return None


def _dt(raw: str | None) -> datetime:
    if not raw:
        return datetime.utcnow()
    try:
        return datetime.fromisoformat(raw.replace("Z", ""))
    except ValueError:
        return datetime.utcnow()


async def migrate(sqlite_path: str, postgres_url: str) -> None:
    source = sqlite3.connect(sqlite_path)
    source.row_factory = sqlite3.Row

    engine = create_async_engine(postgres_url)
    factory = async_sessionmaker(engine, expire_on_commit=False)

    async with factory() as session:
        existing = (await session.execute(select(func.count(Topic.id)))).scalar_one()
        if existing:
            print(f"Target already has {existing} topics — aborting to avoid duplicates.")
            return

        topics = source.execute("SELECT * FROM topic").fetchall()
        for row in topics:
            session.add(Topic(id=row["id"], name=row["name"]))
        print(f"Topics: {len(topics)}")

        questions = source.execute("SELECT * FROM question").fetchall()
        for row in questions:
            session.add(
                Question(
                    id=row["id"],
                    topic_id=row["topic_id"],
                    question_text=row["question_text"],
                    options=_json_list(row["options"]),
                    correct_answer=row["correct_answer"],
                    explanation=row["explanation"],
                    llm_source=row["llm_source"] or "legacy",
                    generated_at=_dt(row["generated_at"]),
                    status=row["status"] or "pending",
                    tags=_json_list(row["tags"] if "tags" in row.keys() else None),  # noqa: SIM118 — sqlite3.Row has no __contains__
                    main_tag=row["main_tag"],
                    sub_tags=_json_list(row["sub_tags"]),
                    difficulty=row["difficulty"],
                    bloom_category=row["bloom_category"],
                    key_concepts=_json_list(row["key_concepts"]),
                    quality_score=row["quality_score"],
                    quality_scores=_json_dict(row["quality_scores"]),
                    quality_decision=row["quality_decision"],
                    diagram_type=row["diagram_type"],
                    diagram_code=row["diagram_code"],
                    category=row["category"],
                    duplicate_of_id=row["duplicate_of_id"],
                    similarity_score=row["similarity_score"],
                )
            )
        print(f"Questions: {len(questions)}")

        logs = source.execute("SELECT * FROM audit_log").fetchall()
        for row in logs:
            session.add(
                AuditLog(
                    id=row["id"],
                    timestamp=_dt(row["timestamp"]),
                    event_type=row["event_type"],
                    topic_name_requested=row["topic_name_requested"],
                    num_requested=row["num_requested"],
                    num_generated_valid=row["num_generated_valid"],
                    num_generated_invalid=row["num_generated_invalid"],
                    llm_source=row["llm_source"],
                    document_ids_used=row["document_ids_used"],
                    question_id=row["question_id"],
                    details=row["details"],
                )
            )
        print(f"Audit logs: {len(logs)}")

        documents = source.execute("SELECT * FROM document").fetchall()
        for row in documents:
            session.add(
                Document(
                    id=row["id"],
                    original_filename=row["original_filename"],
                    stored_filename=row["stored_filename"],
                    filepath_relative=row["filepath_relative"],
                    mimetype=row["mimetype"],
                    uploaded_at=_dt(row["uploaded_at"]),
                    topic_id=row["topic_id"],
                    extraction_error=row["extraction_error"],
                )
            )
        print(f"Documents: {len(documents)} (text will re-extract on next use)")

        await session.commit()

        # Realign PostgreSQL sequences after explicit-ID inserts.
        for table in ("topic", "question", "audit_log", "document"):
            await session.execute(
                text(
                    f"SELECT setval(pg_get_serial_sequence('{table}', 'id'), "
                    f"COALESCE((SELECT MAX(id) FROM {table}), 1))"
                )
            )
        await session.commit()

    await engine.dispose()
    source.close()
    print("Migration complete.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sqlite", required=True, help="Path to legacy app.db")
    parser.add_argument("--postgres", required=True, help="PostgreSQL URL (asyncpg)")
    args = parser.parse_args()
    asyncio.run(migrate(args.sqlite, args.postgres))
