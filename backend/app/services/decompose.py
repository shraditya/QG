"""Topic decomposition: split a broad topic into examinable subtopics."""

import logging
import re

from app.core.config import Settings
from app.prompts.loader import render_prompt
from app.schemas.generation import DecomposeRequest
from app.services.llm import LLMError, build_llm_client
from app.services.parsing import extract_string_array

logger = logging.getLogger(__name__)

# Words that don't change a subtopic's core meaning ("X Basics" == "X Overview").
_FILLER_WORDS = frozenset({
    "basics", "fundamentals", "overview", "concepts", "introduction", "summary",
    "synthesis", "integration", "review", "analysis", "essentials", "principles",
    "advanced", "the", "of", "in", "for", "to", "with", "on", "at", "by", "and",
})
_MAX_PER_CALL = 15


def _core_tokens(name: str) -> frozenset[str]:
    tokens = set(re.findall(r"[a-z0-9]+", name.lower()))
    return frozenset(tokens - _FILLER_WORDS)


def dedup_subtopics(subtopics: list[str]) -> list[str]:
    """Drop case-insensitive and filler-word near-duplicates, keeping order."""
    kept: list[str] = []
    kept_cores: list[frozenset[str]] = []
    seen_lower: set[str] = set()
    for subtopic in subtopics:
        lower = subtopic.lower()
        if lower in seen_lower:
            continue
        core = _core_tokens(subtopic)
        if core and any(
            len(core & other) / len(core | other) >= 0.8 for other in kept_cores if other
        ):
            continue
        seen_lower.add(lower)
        kept.append(subtopic)
        kept_cores.append(core)
    return kept


async def decompose_topic(
    request: DecomposeRequest,
    settings: Settings,
    document_context: str = "",
) -> tuple[list[str], str | None]:
    """Returns (subtopics, error). Large requests are chunked with exclusion
    lists so each LLM call stays reliable for small local models."""
    client = build_llm_client(
        settings,
        provider=request.llm_provider,
        nvidia_api_key=request.nvidia_api_key,
        nvidia_model=request.nvidia_model,
        mistral_api_key=request.mistral_api_key,
        mistral_model=request.mistral_model,
    )

    collected: list[str] = []
    try:
        while len(collected) < request.num_subtopics:
            chunk = min(request.num_subtopics - len(collected), _MAX_PER_CALL)
            prompt = render_prompt(
                "topic_decomposition",
                topic=request.topic,
                num_subtopics=chunk,
                details=request.details,
                document_context=document_context,
                exclude=collected,
            )
            raw = await client.complete(prompt, max_tokens=2000, temperature=0.1)
            new_items = dedup_subtopics(extract_string_array(raw))
            before = len(collected)
            collected = dedup_subtopics(collected + new_items)
            if len(collected) == before:
                break  # model produced nothing new; stop instead of looping
    except LLMError as exc:
        if not collected:
            return [], str(exc)
        logger.warning("Decomposition partially failed: %s", exc)

    collected = collected[: request.num_subtopics]
    if len(collected) < 2:
        return [], f"only {len(collected)} valid subtopic(s) returned"
    return collected, None
