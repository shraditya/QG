"""Parse and validate LLM MCQ responses.

Local models frequently wrap JSON in markdown fences, prepend commentary, or
truncate output, so extraction is defensive: locate the outermost balanced
JSON object, apply cheap syntactic repairs, then strictly validate each
question against the expected shape.
"""

import json
import logging
import random
import re

logger = logging.getLogger(__name__)

_FENCE_RE = re.compile(r"```(?:json)?\s*|\s*```", re.IGNORECASE)
_TRAILING_COMMA_RE = re.compile(r",\s*([}\]])")


def extract_json_object(text: str) -> dict | None:
    """Extract the first balanced top-level JSON object from raw LLM output."""
    cleaned = _FENCE_RE.sub("", text).strip()

    start = cleaned.find("{")
    if start == -1:
        return None

    stack: list[str] = []
    in_string = False
    escaped = False
    for i, char in enumerate(cleaned[start:], start):
        if escaped:
            escaped = False
            continue
        if char == "\\":
            escaped = in_string
            continue
        if char == '"':
            in_string = not in_string
            continue
        if in_string:
            continue
        if char in "{[":
            stack.append(char)
        elif char in "}]":
            if stack:
                stack.pop()
            if not stack:
                return _loads_with_repair(cleaned[start : i + 1])

    # Unbalanced — the response was likely truncated mid-object. Strip any
    # dangling partial entry after the last comma, close open brackets in
    # reverse order, and try once more.
    candidate = cleaned[start:]
    if in_string:
        candidate += '"'
    candidate = re.sub(r",\s*(\"[^\"]*\"?\s*:?\s*)?$", "", candidate)
    candidate += "".join("}" if bracket == "{" else "]" for bracket in reversed(stack))
    return _loads_with_repair(candidate)


def _loads_with_repair(raw: str) -> dict | None:
    for attempt in (raw, _TRAILING_COMMA_RE.sub(r"\1", raw)):
        try:
            parsed = json.loads(attempt)
            return parsed if isinstance(parsed, dict) else None
        except json.JSONDecodeError:
            continue
    logger.warning("Could not parse JSON from LLM output (%d chars)", len(raw))
    return None


def validate_mcq(item: dict, num_options: int) -> dict | None:
    """Normalize one raw question dict; return None if structurally invalid."""
    if not isinstance(item, dict):
        return None

    question = str(item.get("question", "")).strip()
    explanation = str(item.get("explanation", "")).strip()
    correct = str(item.get("correct_answer") or item.get("answer") or "").strip()
    options = item.get("options")

    if not question or not correct or not isinstance(options, list):
        return None

    options = [str(opt).strip() for opt in options if str(opt).strip()]
    if len(options) != num_options or len(set(options)) != len(options):
        return None
    if correct not in options:
        # Tolerate case-only mismatches, a common small-model slip.
        lowered = {opt.lower(): opt for opt in options}
        if correct.lower() in lowered:
            correct = lowered[correct.lower()]
        else:
            return None

    difficulty = str(item.get("difficulty", "medium")).strip().lower()
    if difficulty not in ("easy", "medium", "hard"):
        difficulty = "medium"

    return {
        "question": question,
        "options": options,
        "correct_answer": correct,
        "explanation": explanation or "No explanation provided.",
        "difficulty": difficulty,
    }


def parse_mcq_response(text: str, num_options: int) -> tuple[list[dict], int]:
    """Parse an LLM response into (valid_mcqs, invalid_count)."""
    payload = extract_json_object(text)
    if payload is None:
        return [], 0

    raw_items = payload.get("questions", [])
    if not isinstance(raw_items, list):
        return [], 0

    valid: list[dict] = []
    invalid = 0
    for item in raw_items:
        mcq = validate_mcq(item, num_options)
        if mcq is None:
            invalid += 1
        else:
            valid.append(mcq)
    return valid, invalid


def shuffle_options(mcq: dict, rng: random.Random | None = None) -> dict:
    """Shuffle options in place so the correct answer position is uniform."""
    (rng or random).shuffle(mcq["options"])
    return mcq


def extract_string_array(text: str) -> list[str]:
    """Extract a JSON array of strings (used by topic decomposition)."""
    cleaned = _FENCE_RE.sub("", text).strip()
    start, end = cleaned.find("["), cleaned.rfind("]")
    if start != -1 and end > start:
        try:
            parsed = json.loads(_TRAILING_COMMA_RE.sub(r"\1", cleaned[start : end + 1]))
            if isinstance(parsed, list):
                return [str(s).strip() for s in parsed if str(s).strip()]
        except json.JSONDecodeError:
            pass
    # Fallback: one item per plausible line.
    items = []
    for line in cleaned.splitlines():
        line = line.strip().lstrip("-*•0123456789.) ").strip().strip('",[]')
        if line and len(line) < 100:
            items.append(line)
    return items
