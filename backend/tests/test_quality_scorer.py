"""Tests for the quality scoring service."""

from app.services.quality_scorer import (
    score_question,
    _score_clarity,
    _score_conciseness,
    _score_linguistic_naturalness,
    _score_distractor_diversity,
    _score_explanation_quality,
)


class TestScoreQuestion:
    def test_returns_all_metrics(self):
        mcq = {
            "question": "What is the capital of France?",
            "options": ["London", "Paris", "Berlin", "Madrid"],
            "correct_answer": "Paris",
            "explanation": "Paris is the capital and largest city of France.",
            "difficulty": "easy",
        }
        scores = score_question(mcq)
        assert "overall" in scores
        assert "clarity" in scores
        assert "conciseness" in scores
        assert "linguistic_naturalness" in scores
        assert "distractor_diversity" in scores
        assert "explanation_quality" in scores

    def test_overall_in_range(self):
        mcq = {
            "question": "What is 2+2?",
            "options": ["3", "4", "5", "6"],
            "correct_answer": "4",
            "explanation": "Two plus two equals four.",
            "difficulty": "easy",
        }
        scores = score_question(mcq)
        assert 0 <= scores["overall"] <= 100

    def test_empty_mcq_scores_low(self):
        mcq = {
            "question": "",
            "options": [],
            "correct_answer": "",
            "explanation": "",
            "difficulty": "medium",
        }
        scores = score_question(mcq)
        assert scores["overall"] < 60


class TestClarity:
    def test_good_length_bonus(self):
        score = _score_clarity("What is the primary function of a database index?", ["A", "B", "C", "D"], "A")
        assert score >= 50

    def test_ambiguous_words_penalty(self):
        score = _score_clarity("What might be the several causes of this?", ["A", "B", "C", "D"], "A")
        assert score < 90


class TestConciseness:
    def test_easy_target(self):
        score = _score_conciseness("What is X?", "X is Y.", "easy")
        assert 0 <= score <= 100

    def test_filler_penalty(self):
        score = _score_conciseness("The basically very essential concept is basically X.", "X.", "medium")
        assert score < 70


class TestLinguisticNaturalness:
    def test_ai_pattern_penalty(self):
        score = _score_linguistic_naturalness("Which of the following is best described as X?")
        assert score < 70

    def test_natural_phrases_bonus(self):
        score = _score_linguistic_naturalness("What happens when you drop a table? How would you recover it?")
        assert score > 50


class TestDistractorDiversity:
    def test_diverse_distractors(self):
        score = _score_distractor_diversity(["London", "Paris", "Berlin", "Madrid"], "Paris")
        assert 0 <= score <= 100

    def test_trivial_distractor_penalty(self):
        score = _score_distractor_diversity(["A", "B", "C", "All of the above"], "B")
        assert score < 80


class TestExplanationQuality:
    def test_good_explanation(self):
        score = _score_explanation_quality("Because X causes Y through the Z mechanism, which is why the correct answer is Z.", "Z")
        assert score > 50

    def test_empty_explanation(self):
        score = _score_explanation_quality("", "A")
        assert score == 0
