"""Text similarity and question deduplication.

Default backend is lexical (token Jaccard blended with difflib ratio): zero
heavy dependencies, deterministic, and fast enough for per-request batches.
The scoring function is isolated behind `similarity_score()` so an
embedding-based backend (sentence-transformers) can replace it without
touching callers.
"""

import logging
import re
from collections.abc import Callable
from difflib import SequenceMatcher

logger = logging.getLogger(__name__)

_WORD_RE = re.compile(r"[a-z0-9]+")

# A question pair is compared on both its text and its answer; near-identical
# answers push borderline question matches over the duplicate threshold.
_QUESTION_WEIGHT = 0.75
_ANSWER_WEIGHT = 0.25


def _tokens(text: str) -> frozenset[str]:
    return frozenset(_WORD_RE.findall(text.lower()))


def _lexical_score(a: str, b: str) -> float:
    """Blend token-set Jaccard with sequence ratio. Returns 0.0–1.0."""
    tokens_a, tokens_b = _tokens(a), _tokens(b)
    if not tokens_a or not tokens_b:
        return 0.0
    jaccard = len(tokens_a & tokens_b) / len(tokens_a | tokens_b)
    ratio = SequenceMatcher(None, a.lower().strip(), b.lower().strip()).ratio()
    return 0.5 * jaccard + 0.5 * ratio


# Active scoring implementation. Lexical by default; swapped for an embedding
# model at startup when SIMILARITY_BACKEND=embedding (see use_embedding_backend).
_score_impl: Callable[[str, str], float] = _lexical_score


def use_embedding_backend(model_path: str, device: str = "cpu") -> bool:
    """Switch scoring to sentence-transformers cosine similarity.

    Requires `pip install -r requirements-ml.txt`. Returns False (and keeps
    the lexical backend) if the library or model is unavailable, so the app
    always starts.
    """
    global _score_impl
    try:
        from sentence_transformers import SentenceTransformer

        model = SentenceTransformer(model_path, device=device)
    except Exception as exc:
        logger.warning("Embedding backend unavailable (%s); using lexical scoring", exc)
        return False

    def _embedding_score(a: str, b: str) -> float:
        embeddings = model.encode([a, b], normalize_embeddings=True)
        return float(embeddings[0] @ embeddings[1])

    _score_impl = _embedding_score
    logger.info("Similarity backend: embeddings (%s on %s)", model_path, device)
    return True


def similarity_score(a: str, b: str) -> float:
    """Text similarity, 0.0–1.0, via the active backend."""
    if not a or not b:
        return 0.0
    if a.lower().strip() == b.lower().strip():
        return 1.0
    return _score_impl(a, b)


def question_pair_score(q1: str, a1: str, q2: str, a2: str) -> float:
    return _QUESTION_WEIGHT * similarity_score(q1, q2) + _ANSWER_WEIGHT * similarity_score(a1, a2)


def dedup_batch(mcqs: list[dict], threshold: float) -> list[dict]:
    """Drop questions too similar to an earlier question in the same batch."""
    kept: list[dict] = []
    for candidate in mcqs:
        is_dup = any(
            question_pair_score(
                candidate["question"],
                candidate["correct_answer"],
                existing["question"],
                existing["correct_answer"],
            )
            >= threshold
            for existing in kept
        )
        if not is_dup:
            kept.append(candidate)
    return kept


def filter_against_existing(
    mcqs: list[dict],
    existing: list[tuple[int, str, str]],
    threshold: float,
) -> tuple[list[dict], int]:
    """Drop new questions duplicating existing DB rows (id, text, answer)."""
    kept: list[dict] = []
    removed = 0
    for candidate in mcqs:
        is_dup = any(
            question_pair_score(candidate["question"], candidate["correct_answer"], text, answer)
            >= threshold
            for _, text, answer in existing
        )
        if is_dup:
            removed += 1
        else:
            kept.append(candidate)
    return kept, removed


def best_match(
    question_text: str,
    correct_answer: str,
    existing: list[tuple[int, str, str]],
) -> tuple[int | None, float]:
    """Find the most similar existing question. Returns (id, score)."""
    best_id: int | None = None
    best_score = 0.0
    for existing_id, text, answer in existing:
        score = question_pair_score(question_text, correct_answer, text, answer)
        if score > best_score:
            best_id, best_score = existing_id, score
    return best_id, best_score


def similarity_level(score: float) -> str:
    if score >= 0.90:
        return "HIGH"
    if score >= 0.80:
        return "MEDIUM"
    return "LOW"


# --------------------------------------------------------------------------- #
# Enhanced multi-metric similarity (port of legacy EnhancedSimilarityChecker)
# --------------------------------------------------------------------------- #

# Weighted contribution of each metric to the overall score (legacy weights).
_ENHANCED_WEIGHTS = {
    "semantic_sim": 0.35,      # question + explanation context
    "explanation_sim": 0.25,
    "question_sim": 0.20,
    "options_sim": 0.15,
    "answer_sim": 0.05,
}
# Lexical-overlap levels above which two questions are treated as paraphrases
# and the overall score is boosted by 10% (legacy is_paraphrase rule).
_PARAPHRASE_JACCARD = 0.4
_PARAPHRASE_TOKEN_OVERLAP = 0.5


def _options_similarity(options1: list[str], options2: list[str]) -> float:
    """Blend exact set overlap (40%) with best-match text similarity (60%)."""
    set1 = {opt.lower().strip() for opt in options1 if opt}
    set2 = {opt.lower().strip() for opt in options2 if opt}
    if not set1 or not set2:
        return 0.0
    exact = len(set1 & set2) / max(len(set1), len(set2))
    best_matches = [
        max(similarity_score(o1, o2) for o2 in options2) for o1 in options1 if options2
    ]
    semantic = sum(best_matches) / len(best_matches) if best_matches else 0.0
    return 0.6 * semantic + 0.4 * exact


def enhanced_similarity(q1: dict, q2: dict) -> dict:
    """Five-metric weighted similarity between two question dicts.

    Expects keys: question_text, explanation, options, correct_answer.
    Returns the metric breakdown plus 'overall_score', mirroring the legacy
    EnhancedSimilarityChecker.compute_similarity output.
    """
    text1, text2 = q1.get("question_text", ""), q2.get("question_text", "")
    exp1, exp2 = q1.get("explanation", ""), q2.get("explanation", "")

    metrics = {
        "semantic_sim": similarity_score(f"{text1} {exp1}".strip(), f"{text2} {exp2}".strip()),
        "explanation_sim": similarity_score(exp1, exp2) if exp1 and exp2 else 0.0,
        "question_sim": similarity_score(text1, text2),
        "options_sim": _options_similarity(q1.get("options", []), q2.get("options", [])),
        "answer_sim": similarity_score(q1.get("correct_answer", ""), q2.get("correct_answer", "")),
    }
    overall = sum(_ENHANCED_WEIGHTS[name] * value for name, value in metrics.items())

    tokens1, tokens2 = _tokens(text1), _tokens(text2)
    jaccard = len(tokens1 & tokens2) / len(tokens1 | tokens2) if tokens1 and tokens2 else 0.0
    token_overlap = (
        len(tokens1 & tokens2) / min(len(tokens1), len(tokens2)) if tokens1 and tokens2 else 0.0
    )
    is_paraphrase = jaccard > _PARAPHRASE_JACCARD or token_overlap > _PARAPHRASE_TOKEN_OVERLAP
    if is_paraphrase:
        overall = min(1.0, overall * 1.1)

    return {
        "overall_score": round(overall, 4),
        **{name: round(value, 4) for name, value in metrics.items()},
        "jaccard_q": round(jaccard, 4),
        "token_overlap_q": round(token_overlap, 4),
        "is_paraphrase": is_paraphrase,
    }


def best_enhanced_match(new_question: dict, candidates: list[dict]) -> tuple[int | None, float]:
    """Most similar candidate by enhanced score. Candidates need an 'id' key."""
    best_id: int | None = None
    best_score = 0.0
    for candidate in candidates:
        score = enhanced_similarity(new_question, candidate)["overall_score"]
        if score > best_score:
            best_id, best_score = candidate["id"], score
    return best_id, best_score
