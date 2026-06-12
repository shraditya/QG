"""Question auto-tagging via Groq (OpenAI-compatible API).

Port of the legacy Groq tagging path. One batched call classifies all
questions at once: {main_tag, sub_tags, bloom_category, key_concepts}.
Optional — when GROQ_API_KEY is unset or the call fails, questions keep the
topic name as main_tag (set during generation), matching legacy fallback.
"""

import json
import logging

from app.core.config import Settings
from app.services.llm import ChatCompletionClient, LLMError
from app.services.parsing import extract_json_object

logger = logging.getLogger(__name__)

ALLOWED_BLOOM = {"remember", "understand", "apply", "analyze", "evaluate", "create"}

_TAGGING_PROMPT = """Classify each MCQ below. Return ONLY a JSON object:
{{
  "tags": [
    {{
      "index": 0,
      "main_tag": "<subject area, 1-3 words>",
      "sub_tags": ["<specific concept>", "<specific concept>"],
      "bloom_category": "<remember|understand|apply|analyze|evaluate|create>",
      "key_concepts": ["<concept>", "<concept>"]
    }}
  ]
}}
One entry per question, "index" matching the question number. No prose.

QUESTIONS:
{questions}
"""


def is_configured(settings: Settings) -> bool:
    return bool(settings.groq_api_key)


# Heuristic Bloom classification by leading question pattern — port of the
# legacy keyword tagger's fallback, used when Groq is unavailable.
_BLOOM_PATTERNS: list[tuple[tuple[str, ...], str]] = [
    (("design", "create", "construct", "propose"), "Create"),
    (("evaluate", "which is best", "most appropriate", "judge"), "Evaluate"),
    (("compare", "difference between", "distinguish", "analyze", "classify"), "Analyze"),
    (("how would", "apply", "calculate", "solve", "use the"), "Apply"),
    (("how does", "why", "explain", "what happens"), "Understand"),
]


def heuristic_bloom(question_text: str) -> str:
    text = question_text.lower()
    for keywords, level in _BLOOM_PATTERNS:
        if any(keyword in text for keyword in keywords):
            return level
    return "Remember"


def _heuristic_tags(mcqs: list[dict]) -> list[dict]:
    return [{"bloom_category": heuristic_bloom(mcq["question"])} for mcq in mcqs]


async def tag_questions(mcqs: list[dict], settings: Settings) -> list[dict]:
    """Return per-question tag dicts, aligned by index with the input.

    Groq when configured; heuristic Bloom classification otherwise.
    Failures never break generation.
    """
    if not mcqs:
        return []
    if not is_configured(settings):
        return _heuristic_tags(mcqs)

    client = ChatCompletionClient(
        base_url=settings.groq_base_url,
        api_key=settings.groq_api_key,
        model=settings.groq_tagging_model,
        timeout=60.0,
    )
    numbered = "\n".join(
        f"{i}. {mcq['question']} (answer: {mcq['correct_answer']})"
        for i, mcq in enumerate(mcqs)
    )

    try:
        raw = await client.complete(
            _TAGGING_PROMPT.format(questions=numbered), max_tokens=4096, temperature=0.1
        )
        payload = extract_json_object(raw) or {}
        entries = payload.get("tags", [])
    except (LLMError, json.JSONDecodeError) as exc:
        logger.warning("Groq tagging failed, using heuristic fallback: %s", exc)
        return _heuristic_tags(mcqs)

    results: list[dict] = [{} for _ in mcqs]
    for entry in entries:
        if not isinstance(entry, dict):
            continue
        index = entry.get("index")
        if not isinstance(index, int) or not 0 <= index < len(mcqs):
            continue
        bloom = str(entry.get("bloom_category", "")).lower()
        results[index] = {
            "main_tag": str(entry.get("main_tag", "")).strip()[:100] or None,
            "sub_tags": [str(t).strip() for t in entry.get("sub_tags", []) if str(t).strip()],
            "bloom_category": bloom.capitalize() if bloom in ALLOWED_BLOOM else None,
            "key_concepts": [
                str(c).strip() for c in entry.get("key_concepts", []) if str(c).strip()
            ],
        }
    return results
