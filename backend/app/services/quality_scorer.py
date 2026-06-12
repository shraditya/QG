"""Quality scoring system for MCQs.

Evaluates questions on multiple dimensions: clarity, conciseness,
linguistic naturalness, distractor diversity, and explanation quality.
Ported from the legacy mcq_pipeline/quality_scorer.py.
"""

import re
from typing import Any

AI_GENERATED_PATTERNS = [
    r"which of the following",
    r"in the context of",
    r"according to",
    r"the process by which",
    r"can be defined as",
    r"is characterized by",
    r"refers to",
    r"is an example of",
    r"is best described as",
    r"involves the following",
    r"is accomplished by",
]

NATURAL_PHRASES = [
    "if", "when", "why", "how", "what happens",
    "imagine", "consider", "suppose", "scenario",
    "explain", "describe", "analyze", "evaluate",
    "in this case", "in this situation", "in practice",
]


def score_question(mcq: dict[str, Any]) -> dict[str, float]:
    scores = _compute_scores(mcq)
    weights = {
        "clarity": 0.25,
        "linguistic_naturalness": 0.25,
        "distractor_diversity": 0.20,
        "explanation_quality": 0.20,
        "conciseness": 0.10,
    }
    scores["overall"] = sum(scores[k] * weights[k] for k in weights)
    return scores


def _compute_scores(mcq: dict[str, Any]) -> dict[str, float]:
    question = mcq.get("question", "")
    options = mcq.get("options", [])
    correct = mcq.get("correct_answer", "")
    explanation = mcq.get("explanation", "")
    difficulty = mcq.get("difficulty", "medium")

    return {
        "clarity": _score_clarity(question, options, correct),
        "conciseness": _score_conciseness(question, explanation, difficulty),
        "linguistic_naturalness": _score_linguistic_naturalness(question),
        "distractor_diversity": _score_distractor_diversity(options, correct),
        "explanation_quality": _score_explanation_quality(explanation, correct),
    }


def _score_clarity(question: str, options: list[str], correct: str) -> float:
    score = 50.0
    word_count = len(question.split())
    if 10 <= word_count <= 50:
        score += 15
    elif 5 <= word_count < 10 or 50 < word_count <= 80:
        score += 5
    ambiguous = {"some", "many", "several", "perhaps", "might", "could"}
    if not any(w in question.lower().split() for w in ambiguous):
        score += 10
    if len(options) == 4 and correct in options:
        lengths = [len(o) for o in options]
        correct_idx = options.index(correct)
        avg_len = sum(lengths) / len(lengths)
        if abs(lengths[correct_idx] - avg_len) < avg_len * 0.5:
            score += 10
        else:
            score -= 5
    stems = {_key_words(o) for o in options}
    if len(stems) == len(options):
        score += 15
    return min(100, max(0, score))


def _score_conciseness(question: str, explanation: str, difficulty: str) -> float:
    score = 50.0
    word_count = len(question.split())
    target = {"easy": (10, 25), "medium": (20, 35), "hard": (35, 60)}
    lo, hi = target.get(difficulty, (15, 40))
    if lo <= word_count <= hi:
        score += 25
    elif word_count < lo:
        score += 10
    else:
        score += 5
    exp_wc = len(explanation.split())
    if 30 <= exp_wc <= 100:
        score += 15
    elif 20 <= exp_wc < 30 or 100 < exp_wc <= 150:
        score += 5
    fillers = {"basically", "essentially", "actually", "really", "very", "quite", "somewhat"}
    filler_count = sum(1 for w in fillers if w in question.lower().split())
    score -= min(10, filler_count * 3)
    return min(100, max(0, score))


def _score_linguistic_naturalness(question: str) -> float:
    score = 50.0
    q = question.lower()
    ai_matches = sum(1 for p in AI_GENERATED_PATTERNS if re.search(p, q))
    score -= min(30, ai_matches * 10)
    natural_count = sum(1 for p in NATURAL_PHRASES if p in q)
    score += min(20, natural_count * 5)
    passive = len(re.findall(r"\b(is|are|was|were)\s+\w+ed\b", q))
    score -= min(10, passive * 5)
    contractions = len(re.findall(r"\b\w+'(s|d|ll|ve|re|m)\b", q))
    if contractions > 0:
        score += 5
    return min(100, max(0, score))


def _score_distractor_diversity(options: list[str], correct: str) -> float:
    score = 50.0
    if len(options) != 4:
        return 0.0
    distractors = [o for o in options if o != correct]
    lengths = [len(o) for o in distractors]
    correct_len = len(correct)
    if lengths:
        avg_diff = sum(abs(l - correct_len) for l in lengths) / len(lengths)
        if avg_diff < correct_len * 0.3:
            score += 15
        elif avg_diff < correct_len * 0.5:
            score += 5
        kw_sets = [_key_words(d) for d in distractors]
        diversity = _semantic_diversity(kw_sets)
        score += diversity * 20
    for d in distractors:
        if d.lower() in {"yes", "no", "true", "false", "maybe", "all of the above"}:
            score -= 20
        overlap = len(set(d.lower().split()) & set(correct.lower().split()))
        if overlap > len(d.split()) * 0.7:
            score -= 10
    return min(100, max(0, score))


def _score_explanation_quality(explanation: str, correct_answer: str) -> float:
    if not explanation:
        return 0.0
    score = 50.0
    answer_kw = {w for w in correct_answer.lower().split() if len(w) > 3}
    exp_kw = {w for w in explanation.lower().split() if len(w) > 3}
    if answer_kw & exp_kw:
        score += 15
    wc = len(explanation.split())
    if 30 <= wc <= 150:
        score += 15
    elif 20 <= wc < 30:
        score += 8
    markers = ["because", "since", "therefore", "thus", "this explains", "this is why"]
    if any(m in explanation.lower() for m in markers):
        score += 15
    if wc > 50:
        score += 5
    return min(100, max(0, score))


def _key_words(text: str) -> frozenset:
    stop = {"a", "an", "the", "is", "are", "was", "were", "be", "and", "or", "in", "on", "at", "by", "to"}
    return frozenset(w.lower() for w in text.split() if w.lower() not in stop and len(w) > 2)


def _semantic_diversity(keyword_sets: list[frozenset]) -> float:
    if len(keyword_sets) < 2:
        return 0.5
    total = overlapping = 0
    for i in range(len(keyword_sets)):
        for j in range(i + 1, len(keyword_sets)):
            total += 1
            if keyword_sets[i] & keyword_sets[j]:
                overlapping += 1
    if total == 0:
        return 0.5
    return 1.0 - (overlapping / total)
