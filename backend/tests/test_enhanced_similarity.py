"""Unit tests for the 5-metric enhanced similarity checker
(port of legacy EnhancedSimilarityChecker)."""

from app.services.similarity import best_enhanced_match, enhanced_similarity


def _question(text, answer, options, explanation):
    return {
        "question_text": text,
        "correct_answer": answer,
        "options": options,
        "explanation": explanation,
    }


IDENTICAL_A = _question(
    "How many layers does the OSI model have?",
    "Seven",
    ["Seven", "Five", "Four", "Nine"],
    "The OSI model defines seven layers.",
)
PARAPHRASE_B = _question(
    "How many layers are in the OSI model?",
    "Seven",
    ["Seven", "Three", "Six", "Eight"],
    "The OSI reference model has seven layers.",
)
UNRELATED_C = _question(
    "Who won the 1983 Cricket World Cup?",
    "India",
    ["India", "Australia", "England", "Pakistan"],
    "India defeated the West Indies in the 1983 final.",
)


class TestEnhancedSimilarity:
    def test_identical_questions_score_near_one(self):
        result = enhanced_similarity(IDENTICAL_A, IDENTICAL_A)
        assert result["overall_score"] >= 0.99
        assert result["is_paraphrase"] is True

    def test_paraphrase_detected_and_boosted(self):
        result = enhanced_similarity(IDENTICAL_A, PARAPHRASE_B)
        assert result["is_paraphrase"] is True
        # Lexical backend: ~0.71 for this pair; the embedding backend scores
        # paraphrases higher (legacy flags at >= 0.80 with the MiniLM model).
        assert result["overall_score"] >= 0.65
        assert result["answer_sim"] == 1.0
        # Paraphrase must clearly outrank an unrelated pair.
        unrelated = enhanced_similarity(IDENTICAL_A, UNRELATED_C)
        assert result["overall_score"] > unrelated["overall_score"] + 0.3

    def test_unrelated_questions_score_low(self):
        result = enhanced_similarity(IDENTICAL_A, UNRELATED_C)
        assert result["overall_score"] < 0.40
        assert result["is_paraphrase"] is False

    def test_metric_breakdown_present(self):
        result = enhanced_similarity(IDENTICAL_A, PARAPHRASE_B)
        for key in ("semantic_sim", "explanation_sim", "question_sim",
                    "options_sim", "answer_sim", "jaccard_q", "token_overlap_q"):
            assert key in result

    def test_empty_options_handled(self):
        bare = _question("What is X?", "Y", [], "")
        result = enhanced_similarity(bare, IDENTICAL_A)
        assert result["options_sim"] == 0.0


class TestBestEnhancedMatch:
    def test_finds_paraphrase(self):
        candidates = [{"id": 1, **UNRELATED_C}, {"id": 2, **PARAPHRASE_B}]
        match_id, score = best_enhanced_match(IDENTICAL_A, candidates)
        assert match_id == 2
        assert score >= 0.65

    def test_empty_candidates(self):
        assert best_enhanced_match(IDENTICAL_A, []) == (None, 0.0)
