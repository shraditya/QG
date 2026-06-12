"""GLAMS question-bank integration (port of the legacy proxy endpoints).

Talks to two external GLAMS services:
- auth service        — admin verification (Bearer token + sessionId)
- question bank       — category listing and question import

Import maps questions into the GLAMS payload shape (q1..qN with exactly four
incorrect answers each) and records a QuestionGlamsMapping per imported
question so re-imports into the same category are tracked.
"""

import logging

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.db.models import Question, QuestionGlamsMapping

logger = logging.getLogger(__name__)


class GlamsError(Exception):
    def __init__(self, message: str, status_code: int = 502):
        super().__init__(message)
        self.status_code = status_code


async def verify_admin(
    settings: Settings, access_token: str | None, session_id: str | None
) -> tuple[bool, str, dict | None]:
    """Verify admin status via the GLAMS auth service."""
    if not access_token or not session_id:
        return False, "Missing access token or session ID", None

    url = f"{settings.glams_auth_base_url.rstrip('/')}/api/verify-admin"
    headers = {"Authorization": f"Bearer {access_token}", "sessionId": session_id}
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.get(url, headers=headers)
            payload = response.json() if response.content else {}
            is_admin = bool(payload.get("isAdmin"))
            return is_admin, payload.get("message", "Admin verification completed"), payload
    except httpx.HTTPError as exc:
        logger.warning("GLAMS admin verification failed: %s", exc)
        return False, "Failed to verify with GLAMS auth service", None


async def _request(
    settings: Settings, path: str, method: str = "GET", payload: dict | None = None
) -> dict:
    if not settings.glams_service_key:
        raise GlamsError("GLAMS_SERVICE_KEY is not configured", status_code=503)
    url = f"{settings.glams_question_bank_base_url.rstrip('/')}{path}"
    headers = {"x-service-key": settings.glams_service_key}
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.request(method, url, headers=headers, json=payload)
            response.raise_for_status()
            return response.json() if response.content else {}
    except httpx.HTTPStatusError as exc:
        raise GlamsError(f"GLAMS request failed: {exc.response.text[:300]}") from exc
    except httpx.HTTPError as exc:
        raise GlamsError(f"GLAMS unreachable: {exc}") from exc


async def fetch_categories(settings: Settings) -> list:
    response = await _request(settings, "/categories?offset=0&limit=500")
    return response.get("categories", [])


async def import_questions(
    session: AsyncSession,
    settings: Settings,
    category_id: str,
    question_ids: list[int],
    category_name: str = "Unknown",
) -> dict:
    """Import questions into a GLAMS category. Returns the legacy response
    shape: imported/skipped counts plus the raw GLAMS response."""
    stmt = select(Question).where(Question.id.in_(question_ids))
    questions_by_id = {q.id: q for q in (await session.execute(stmt)).scalars()}

    mapped: dict[str, dict] = {}
    skipped: list[dict] = []
    sequence = 1
    for qid in question_ids:
        question = questions_by_id.get(qid)
        if question is None:
            skipped.append({"question_id": qid, "reason": "Question not found"})
            continue
        incorrect = [opt for opt in (question.options or []) if opt != question.correct_answer]
        if len(incorrect) < 4:
            skipped.append(
                {
                    "question_id": qid,
                    "reason": "Needs at least 4 incorrect options (5 total options recommended)",
                }
            )
            continue
        mapped[f"q{sequence}"] = {
            "question": question.question_text,
            "correctAnswer": question.correct_answer,
            "incorrectAnswers": {f"ic{i + 1}": opt for i, opt in enumerate(incorrect[:4])},
            "difficultyLevel": "Medium",
            "point": 1,
            "questionExplanation": question.explanation or "",
        }
        sequence += 1

    if not mapped:
        raise GlamsError("No questions were eligible for import", status_code=400)

    glams_response = await _request(
        settings, "/questions/add", method="POST",
        payload={"categoryId": category_id, "questions": mapped},
    )

    # Record mappings (skip ones already imported into this category).
    skipped_ids = {item["question_id"] for item in skipped}
    for qid in question_ids:
        if qid not in questions_by_id or qid in skipped_ids:
            continue
        exists_stmt = select(QuestionGlamsMapping).where(
            QuestionGlamsMapping.question_id == qid,
            QuestionGlamsMapping.glams_category_id == category_id,
        )
        if (await session.execute(exists_stmt)).scalar_one_or_none() is None:
            session.add(
                QuestionGlamsMapping(
                    question_id=qid,
                    glams_category_id=category_id,
                    glams_category_name=category_name,
                )
            )
    await session.commit()

    return {
        "message": "Questions imported to GLAMS successfully",
        "imported_count": len(mapped),
        "skipped_count": len(skipped),
        "skipped": skipped,
        "glams_response": glams_response,
    }
