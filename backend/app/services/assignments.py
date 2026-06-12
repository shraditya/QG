"""Assignment generation: theory + coding questions with time estimates."""

import logging
import re

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.db.models import Assignment
from app.prompts.loader import render_prompt
from app.services.llm import build_llm_client
from app.services.parsing import extract_json_object

logger = logging.getLogger(__name__)

_VALID_COMPLEXITIES = {"short", "medium", "long", "project"}
# Midpoint hours per complexity bucket, used when time strings don't parse.
_HOURS_BY_COMPLEXITY = {"short": 0.25, "medium": 0.5, "long": 1.0, "project": 2.0}


class AssignmentError(Exception):
    """Raised when the LLM output cannot be turned into a valid assignment."""


async def generate_assignment(
    session: AsyncSession,
    settings: Settings,
    topic: str,
    theory_count: int,
    coding_count: int,
) -> Assignment:
    client = build_llm_client(settings)
    prompt = render_prompt(
        "assignment_generation",
        topic=topic,
        theory_count=theory_count,
        coding_count=coding_count,
    )
    raw = await client.complete(prompt, max_tokens=settings.mcq_max_tokens_cap, temperature=0.7)

    payload = extract_json_object(raw)
    if not payload or not isinstance(payload.get("questions"), list):
        raise AssignmentError("LLM did not return a parseable assignment")

    questions = [q for q in (_normalize(item) for item in payload["questions"]) if q]
    if not questions:
        raise AssignmentError("No valid assignment questions in LLM response")

    total_hours = round(sum(_estimate_hours(q) for q in questions), 2)
    stats = {
        "theory_count": sum(1 for q in questions if q["type"] == "theory"),
        "coding_count": sum(1 for q in questions if q["type"] == "coding"),
        "total_questions": len(questions),
        "complexity_distribution": _distribution(questions),
    }

    assignment = Assignment(
        topic=topic,
        summary=str(payload.get("summary", "")).strip(),
        total_estimated_time=_format_hours(total_hours),
        total_hours=total_hours,
        questions=questions,
        subtopics=[str(s).strip() for s in payload.get("subtopics", []) if str(s).strip()],
        stats=stats,
    )
    session.add(assignment)
    await session.commit()
    return assignment


def _normalize(item: object) -> dict | None:
    if not isinstance(item, dict) or not str(item.get("question", "")).strip():
        return None
    question_type = str(item.get("type", "theory")).lower()
    complexity = str(item.get("complexity", "medium")).lower()
    return {
        "question": str(item["question"]).strip(),
        "type": question_type if question_type in ("theory", "coding") else "theory",
        "subtopic": str(item.get("subtopic", "")).strip(),
        "estimated_time": str(item.get("estimated_time", "30 minutes")).strip(),
        "complexity": complexity if complexity in _VALID_COMPLEXITIES else "medium",
        "hints": [str(h).strip() for h in item.get("hints", []) if str(h).strip()],
        "tested_concepts": [
            str(c).strip() for c in item.get("tested_concepts", []) if str(c).strip()
        ],
        "steps": [str(s).strip() for s in item.get("steps", []) if str(s).strip()],
    }


def _estimate_hours(question: dict) -> float:
    """Parse '45 minutes' / '1.5 hours'; fall back to the complexity bucket."""
    match = re.search(r"(\d+(?:\.\d+)?)\s*(minute|min|hour|hr)", question["estimated_time"].lower())
    if match:
        value = float(match.group(1))
        return value / 60 if match.group(2).startswith(("min",)) else value
    return _HOURS_BY_COMPLEXITY[question["complexity"]]


def _distribution(questions: list[dict]) -> dict[str, int]:
    dist: dict[str, int] = {}
    for q in questions:
        dist[q["complexity"]] = dist.get(q["complexity"], 0) + 1
    return dist


def _format_hours(hours: float) -> str:
    if hours < 1:
        return f"{round(hours * 60)} minutes"
    return f"{hours:g} hours"
