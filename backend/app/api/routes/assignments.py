"""Assignment endpoints: generation (LLM), listing, detail, delete."""

import math

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, select

from app.api.deps import AppSettings, DbSession
from app.db.models import Assignment
from app.services.assignments import AssignmentError, generate_assignment
from app.services.llm import LLMError

router = APIRouter(tags=["assignments"])


class GenerateAssignmentRequest(BaseModel):
    topic: str = Field(min_length=1, max_length=300)
    theory_count: int = Field(default=5, ge=0, le=20)
    coding_count: int = Field(default=3, ge=0, le=20)


def _to_dict(a: Assignment, include_questions: bool) -> dict:
    data = {
        "id": a.id,
        "topic": a.topic,
        "summary": a.summary,
        "total_estimated_time": a.total_estimated_time,
        "total_hours": a.total_hours,
        "subtopics": a.subtopics,
        "stats": a.stats,
        "created_at": a.created_at.isoformat() + "Z",
    }
    if include_questions:
        data["questions"] = a.questions
    return data


@router.get("/assignments")
async def list_assignments(session: DbSession, page: int = 1, limit: int = 10) -> dict:
    page, limit = max(1, page), min(max(1, limit), 100)
    total = (await session.execute(select(func.count(Assignment.id)))).scalar_one()
    stmt = (
        select(Assignment)
        .order_by(Assignment.created_at.desc())
        .offset((page - 1) * limit)
        .limit(limit)
    )
    assignments = (await session.execute(stmt)).scalars().all()
    return {
        "assignments": [_to_dict(a, include_questions=False) for a in assignments],
        "pagination": {
            "current_page": page,
            "total_pages": max(1, math.ceil(total / limit)),
            "total_count": total,
        },
    }


@router.get("/assignments/{assignment_id}")
async def get_assignment(assignment_id: int, session: DbSession) -> dict:
    assignment = await session.get(Assignment, assignment_id)
    if assignment is None:
        raise HTTPException(status_code=404, detail="Assignment not found")
    return _to_dict(assignment, include_questions=True)


@router.delete("/assignments/{assignment_id}")
async def delete_assignment(assignment_id: int, session: DbSession) -> dict:
    assignment = await session.get(Assignment, assignment_id)
    if assignment is None:
        raise HTTPException(status_code=404, detail="Assignment not found")
    await session.delete(assignment)
    await session.commit()
    return {"message": "Assignment deleted"}


@router.post("/generate/assignment")
async def create_assignment(
    request: GenerateAssignmentRequest, session: DbSession, settings: AppSettings
) -> dict:
    if request.theory_count + request.coding_count == 0:
        raise HTTPException(status_code=422, detail="Request at least one question")
    try:
        assignment = await generate_assignment(
            session, settings, request.topic, request.theory_count, request.coding_count
        )
    except LLMError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    except AssignmentError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    return {
        "message": f"Assignment generated with {len(assignment.questions)} questions",
        "assignment": _to_dict(assignment, include_questions=True),
    }
