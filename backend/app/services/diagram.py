"""Diagram-based reasoning MCQ generation service.

Generates MCQs with visual artifacts (code, flowcharts, SQL schemas,
wireframes) using the existing LLM infrastructure. Ported from the legacy
diagram_service.py and reasoning_mcq_mistral.py modules.
"""

import logging
from typing import Any

from app.core.config import Settings
from app.services.llm import ChatCompletionClient, build_llm_client
from app.prompts.loader import render_prompt

logger = logging.getLogger(__name__)

VALID_DIAGRAM_STYLES = [
    "code_trace",
    "flowchart_trace",
    "sql_query",
    "wireframe_analysis",
]

DIAGRAM_CATEGORY_MAP = {
    "code_trace": "Code",
    "flowchart_trace": "Flowchart",
    "sql_query": "Database",
    "wireframe_analysis": "Wireframe",
}

DIAGRAM_TYPE_MAP = {
    "Code": "code",
    "Flowchart": "mermaid",
    "Wireframe": "mermaid",
    "Database": "sql",
}

MAX_ATTEMPTS = 3
RETRY_TEMPERATURES = [0.7, 0.4, 0.1]


async def generate_diagram_mcqs(
    settings: Settings,
    topic: str,
    target_count: int = 4,
    styles: list[str] | None = None,
    categories: list[str] | None = None,
    details: str = "",
    llm_provider: str = "local",
    nvidia_api_key: str | None = None,
    nvidia_model: str | None = None,
    mistral_api_key: str | None = None,
    mistral_model: str | None = None,
) -> list[dict[str, Any]]:
    """Generate diagram/reasoning MCQs for the given topic.

    Each MCQ includes a diagram artifact (code snippet, flowchart, SQL schema,
    or wireframe) that the question requires reasoning about.
    """
    client = build_llm_client(
        settings,
        provider=llm_provider,
        nvidia_api_key=nvidia_api_key,
        nvidia_model=nvidia_model,
        mistral_api_key=mistral_api_key,
        mistral_model=mistral_model,
    )

    if categories:
        cat_list = categories
    elif styles:
        cat_list = [DIAGRAM_CATEGORY_MAP.get(s, "Code") for s in styles]
        if not cat_list:
            cat_list = ["Code", "Flowchart", "Wireframe", "Database"]
    else:
        cat_list = _categories_for_count(target_count)

    cat_list = [cat_list[i % len(cat_list)] for i in range(target_count)]

    items: list[dict[str, Any]] = []
    for index, category in enumerate(cat_list, start=1):
        result = await _generate_single(client, settings, topic, category, details)
        if result:
            items.append(result)

    mcqs = []
    for m in items:
        mcqs.append({
            "question": m.get("question", ""),
            "options": m.get("options", []),
            "correct_answer": m.get("correct_answer", ""),
            "explanation": m.get("explanation", ""),
            "difficulty": "medium",
            "style": "diagram",
            "diagram_type": m.get("diagram_type", ""),
            "diagram_code": m.get("diagram_code", ""),
        })

    return mcqs


async def _generate_single(
    client: ChatCompletionClient,
    settings: Settings,
    topic: str,
    category: str,
    details: str,
) -> dict[str, Any] | None:
    for attempt in range(MAX_ATTEMPTS):
        temperature = RETRY_TEMPERATURES[attempt] if attempt < len(RETRY_TEMPERATURES) else 0.7
        prompt = render_prompt(
            "mcq_diagram",
            topic=topic,
            category=category,
            category_description=_category_rule(category),
            allowed_diagram_types=_allowed_types(category),
            details=details,
        )
        try:
            raw = await client.complete(prompt, max_tokens=2048, temperature=temperature)
            mcqs = _parse_diagram_response(raw)
            if mcqs and _validate_diagram_mcq(mcqs[0], category):
                return mcqs[0]
        except Exception as exc:
            logger.warning("Diagram attempt %d failed for %s: %s", attempt + 1, category, exc)
    return None


def _parse_diagram_response(raw: str) -> list[dict[str, Any]]:
    import json
    import re

    cleaned = raw.strip()
    fenced = re.search(r"```(?:json)?\s*([\s\S]*?)\s*```", cleaned)
    if fenced:
        cleaned = fenced.group(1).strip()

    try:
        data = json.loads(cleaned)
    except json.JSONDecodeError:
        brace_start = cleaned.find("{")
        brace_end = cleaned.rfind("}")
        if brace_start >= 0 and brace_end > brace_start:
            try:
                data = json.loads(cleaned[brace_start : brace_end + 1])
            except json.JSONDecodeError:
                return []
        else:
            return []

    mcqs = []
    raw_mcqs = data.get("mcqs") or data.get("questions") or [data]
    for m in raw_mcqs if isinstance(raw_mcqs, list) else [raw_mcqs]:
        if not isinstance(m, dict):
            continue
        options = m.get("options") or []
        answer_index = m.get("answer")
        if isinstance(answer_index, int) and 0 <= answer_index < len(options):
            correct = options[answer_index]
        else:
            correct = m.get("correct_answer") or (options[0] if options else "")

        mcqs.append({
            "question": m.get("question", ""),
            "options": options,
            "correct_answer": correct,
            "explanation": m.get("explanation", ""),
            "diagram_type": m.get("diagramType") or m.get("diagram_type") or "",
            "diagram_code": m.get("diagramCode") or m.get("diagram_code") or "",
            "category": m.get("category", ""),
        })
    return mcqs


def _validate_diagram_mcq(mcq: dict[str, Any], expected_category: str) -> bool:
    if not mcq.get("question") or not mcq.get("options") or not mcq.get("correct_answer"):
        return False
    if len(mcq["options"]) != 4:
        return False
    if not mcq.get("diagram_code"):
        return False
    if mcq["correct_answer"] not in mcq["options"]:
        return False
    return True


def _category_rule(category: str) -> str:
    return {
        "Code": (
            "Generate Python 3 code only, 4-10 lines max, one final print statement, "
            "deterministic single-threaded logic. Use loops with at most 5 iterations. "
            "The correct option must exactly match the printed output."
        ),
        "Flowchart": (
            "Use Mermaid flowchart syntax (diagram_type='mermaid'). "
            "Example: flowchart TD\\n    A[Start] --> B[Read x]\\n    B --> C{x > 3?}\\n    C -->|Yes| D[Process]\\n    C -->|No| E[Wait]\\n    D --> F[End]\\n    E --> F"
        ),
        "Wireframe": (
            "Use Mermaid flowchart (diagram_type='mermaid') for UI/UX flow diagrams. "
            "Example: flowchart LR\\n    A[Login Page] --> B{Valid Credentials?}\\n    B -->|Yes| C[Dashboard]\\n    B -->|No| D[Error: Access Denied]"
        ),
        "Database": (
            "Use SQL schema (diagram_type='sql') with CREATE TABLE and 2-4 INSERT rows. "
            "Ask for the result, count, row name, or constraint outcome of a SELECT/JOIN operation."
        ),
    }.get(category, "Generate a reasoning MCQ with a visual diagram artifact.")


def _allowed_types(category: str) -> str:
    mapping = {
        "Code": "code",
        "Flowchart": "mermaid | ascii",
        "Wireframe": "mermaid | html | svg",
        "Database": "sql | mermaid",
    }
    return mapping.get(category, "code | mermaid")


def _categories_for_count(count: int) -> list[str]:
    seq = ["Code", "Flowchart", "Wireframe", "Database"]
    return [seq[i % len(seq)] for i in range(count)]
