"""Question listing, review (accept/reject/edit), and similarity endpoints."""

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.api.deps import AppSettings, DbSession
from app.db.models import AuditLog, Question
from app.repositories.audit import AuditLogRepository
from app.repositories.question import QuestionRepository
from app.schemas.question import (
    DuplicatePair,
    DuplicatesResponse,
    QuestionActionResponse,
    QuestionContentUpdate,
    QuestionOut,
    QuestionTagsUpdate,
    SimilarityCheckRequest,
)
from app.services import similarity

router = APIRouter(tags=["questions"])


async def _get_or_404(repo: QuestionRepository, question_id: int) -> Question:
    question = await repo.get(question_id)
    if question is None:
        raise HTTPException(status_code=404, detail="Question not found")
    return question


@router.get("/questions", response_model=list[QuestionOut])
async def list_questions(
    session: DbSession,
    topic_id: int | None = None,
    status: str | None = None,
) -> list[QuestionOut]:
    questions = await QuestionRepository(session).list(topic_id=topic_id, status=status)
    return [QuestionOut.from_model(q) for q in questions]


@router.get("/questions/pending", response_model=list[QuestionOut])
async def list_pending_questions(
    session: DbSession, topic_id: int | None = None
) -> list[QuestionOut]:
    questions = await QuestionRepository(session).list(topic_id=topic_id, status="pending")
    return [QuestionOut.from_model(q) for q in questions]


@router.get("/questions/pending/duplicates", response_model=DuplicatesResponse)
async def list_pending_duplicates(
    session: DbSession, topic_id: int | None = None
) -> DuplicatesResponse:
    repo = QuestionRepository(session)
    flagged = await repo.list_flagged_duplicates(topic_id=topic_id)

    originals = await repo.list_by_ids([q.duplicate_of_id for q in flagged if q.duplicate_of_id])
    originals_by_id = {q.id: q for q in originals}

    pairs = [
        DuplicatePair(
            duplicate_question=QuestionOut.from_model(q),
            original_question=QuestionOut.from_model(originals_by_id[q.duplicate_of_id]),
            similarity_score=q.similarity_score or 0.0,
            similarity_level=similarity.similarity_level(q.similarity_score or 0.0),
        )
        for q in flagged
        if q.duplicate_of_id in originals_by_id
    ]
    return DuplicatesResponse(count=len(pairs), duplicates=pairs)


@router.post("/questions/pending/check-similarity")
async def check_pending_similarity(
    payload: SimilarityCheckRequest, session: DbSession, settings: AppSettings
) -> dict:
    """Pairwise similarity over a topic's pending questions; optionally flag
    the newer question of each pair in the database."""
    repo = QuestionRepository(session)
    pending = await repo.list(topic_id=payload.topic_id, status="pending")

    similar_pairs = []
    counts = {"HIGH": 0, "MEDIUM": 0, "LOW": 0}
    flagged: dict[int, tuple[int, float]] = {}  # newer_id -> (older_id, score)

    for i, q1 in enumerate(pending):
        for q2 in pending[i + 1 :]:
            question_sim = similarity.similarity_score(q1.question_text, q2.question_text)
            answer_sim = similarity.similarity_score(q1.correct_answer, q2.correct_answer)
            score = similarity.question_pair_score(
                q1.question_text, q1.correct_answer, q2.question_text, q2.correct_answer
            )
            if score < payload.threshold:
                continue
            level = similarity.similarity_level(score)
            counts[level] += 1
            similar_pairs.append(
                {
                    "id1": q1.id,
                    "id2": q2.id,
                    "text1": q1.question_text,
                    "text2": q2.question_text,
                    "score": round(score, 4),
                    "label": level,
                    "question_sim": round(question_sim, 4),
                    "answer_sim": round(answer_sim, 4),
                }
            )
            newer, older = (q1, q2) if q1.id > q2.id else (q2, q1)
            if newer.id not in flagged or score > flagged[newer.id][1]:
                flagged[newer.id] = (older.id, score)

    duplicates_updated = 0
    if payload.save_to_db and flagged:
        by_id = {q.id: q for q in pending}
        for newer_id, (older_id, score) in flagged.items():
            question = by_id[newer_id]
            question.duplicate_of_id = older_id
            question.similarity_score = round(score, 4)
            duplicates_updated += 1
        await session.commit()

    return {
        "topic_id": payload.topic_id,
        "question_count": len(pending),
        "similar_pairs": similar_pairs,
        "duplicates_updated": duplicates_updated,
        "summary": {
            "total": len(similar_pairs),
            "high": counts["HIGH"],
            "medium": counts["MEDIUM"],
            "low": counts["LOW"],
        },
        "threshold": payload.threshold,
    }


class LegacySimilarityCheckRequest(BaseModel):
    question_ids: list[int] = Field(min_length=2)
    threshold: float = Field(default=0.75, ge=0.0, le=1.0)


@router.post("/questions/similarity-check")
async def legacy_similarity_check(
    payload: LegacySimilarityCheckRequest, session: DbSession
) -> dict:
    """Pairwise similarity across an explicit list of question IDs
    (legacy endpoint shape, including shared_tags)."""
    questions = await QuestionRepository(session).list_by_ids(payload.question_ids)
    if len(questions) < 2:
        raise HTTPException(status_code=400, detail="At least 2 valid questions required")

    similar_pairs = []
    for i, q1 in enumerate(questions):
        for q2 in questions[i + 1 :]:
            question_sim = similarity.similarity_score(q1.question_text, q2.question_text)
            answer_sim = similarity.similarity_score(q1.correct_answer, q2.correct_answer)
            final_sim = similarity.question_pair_score(
                q1.question_text, q1.correct_answer, q2.question_text, q2.correct_answer
            )
            if final_sim < payload.threshold:
                continue
            tags1 = {q1.main_tag} if q1.main_tag else set()
            tags1.update(q1.sub_tags or [])
            tags2 = {q2.main_tag} if q2.main_tag else set()
            tags2.update(q2.sub_tags or [])
            similar_pairs.append(
                {
                    "id1": q1.id,
                    "id2": q2.id,
                    "q1": q1.question_text,
                    "q2": q2.question_text,
                    "question_sim": round(question_sim, 4),
                    "answer_sim": round(answer_sim, 4),
                    "final_sim": round(final_sim, 4),
                    "label": similarity.similarity_level(final_sim),
                    "shared_tags": sorted(tags1 & tags2),
                }
            )

    similar_pairs.sort(key=lambda pair: pair["final_sim"], reverse=True)
    return {
        "question_count": len(questions),
        "similar_pairs": similar_pairs,
        "threshold": payload.threshold,
    }


@router.post("/questions/auto-tag")
async def auto_tag_pending(
    session: DbSession,
    settings: AppSettings,
    topic_id: int | None = None,
) -> dict:
    """Tag pending questions via Groq; no-op with a clear message if unset."""
    from app.services import tagging

    if not tagging.is_configured(settings):
        raise HTTPException(status_code=503, detail="GROQ_API_KEY not configured")

    repo = QuestionRepository(session)
    pending = await repo.list(topic_id=topic_id, status="pending")
    if not pending:
        return {"message": "No pending questions to tag", "tagged": 0}

    mcqs = [{"question": q.question_text, "correct_answer": q.correct_answer} for q in pending]
    tags = await tagging.tag_questions(mcqs, settings)

    tagged = 0
    for question, tag in zip(pending, tags, strict=True):
        if not tag:
            continue
        question.main_tag = tag.get("main_tag") or question.main_tag
        question.sub_tags = tag.get("sub_tags") or question.sub_tags
        question.bloom_category = tag.get("bloom_category") or question.bloom_category
        question.key_concepts = tag.get("key_concepts") or question.key_concepts
        tagged += 1
    await session.commit()
    return {"message": f"Tagged {tagged} questions", "tagged": tagged}


@router.post("/questions/recalculate-similarity")
async def recalculate_similarity(
    session: DbSession,
    settings: AppSettings,
    topic_id: int | None = None,
) -> dict:
    """Re-check every pending question against accepted + earlier pending
    questions, refreshing duplicate flags (legacy full re-check)."""
    repo = QuestionRepository(session)
    pending = await repo.list(topic_id=topic_id, status="pending")

    flagged = 0
    cleared = 0
    for question in pending:
        existing = await repo.list_texts_for_dedup(
            question.topic_id, settings.existing_questions_context_limit
        )
        candidates = [(qid, text, ans) for qid, text, ans in existing if qid < question.id]
        dup_id, score = similarity.best_match(
            question.question_text, question.correct_answer, candidates
        )
        if dup_id is not None and score >= settings.duplicate_flag_threshold:
            question.duplicate_of_id = dup_id
            question.similarity_score = round(score, 4)
            flagged += 1
        elif question.duplicate_of_id is not None:
            question.duplicate_of_id = None
            question.similarity_score = None
            cleared += 1
    await session.commit()
    return {
        "message": f"Re-checked {len(pending)} pending questions",
        "checked": len(pending),
        "flagged": flagged,
        "cleared": cleared,
    }


@router.get("/questions/{question_id}", response_model=QuestionOut)
async def get_question(question_id: int, session: DbSession) -> QuestionOut:
    question = await _get_or_404(QuestionRepository(session), question_id)
    return QuestionOut.from_model(question)


@router.post("/questions/{question_id}/accept", response_model=QuestionActionResponse)
async def accept_question(question_id: int, session: DbSession) -> QuestionActionResponse:
    return await _review(session, question_id, "accepted", "accept")


@router.post("/questions/{question_id}/reject", response_model=QuestionActionResponse)
async def reject_question(question_id: int, session: DbSession) -> QuestionActionResponse:
    return await _review(session, question_id, "rejected", "reject")


async def _review(
    session, question_id: int, new_status: str, event_type: str
) -> QuestionActionResponse:
    repo = QuestionRepository(session)
    question = await _get_or_404(repo, question_id)
    question.status = new_status
    AuditLogRepository(session).add(AuditLog(event_type=event_type, question_id=question.id))
    await session.commit()
    return QuestionActionResponse(
        message=f"Question {new_status}", question=QuestionOut.from_model(question)
    )


@router.put("/questions/{question_id}/content", response_model=QuestionActionResponse)
async def update_question_content(
    question_id: int, payload: QuestionContentUpdate, session: DbSession
) -> QuestionActionResponse:
    repo = QuestionRepository(session)
    question = await _get_or_404(repo, question_id)
    question.options = payload.options
    question.correct_answer = payload.correct_answer
    await session.commit()
    return QuestionActionResponse(
        message="Question content updated", question=QuestionOut.from_model(question)
    )


@router.put("/questions/{question_id}/tags", response_model=QuestionActionResponse)
async def update_question_tags(
    question_id: int, payload: QuestionTagsUpdate, session: DbSession
) -> QuestionActionResponse:
    repo = QuestionRepository(session)
    question = await _get_or_404(repo, question_id)
    question.tags = payload.tags
    await session.commit()
    return QuestionActionResponse(
        message="Question tags updated", question=QuestionOut.from_model(question)
    )
