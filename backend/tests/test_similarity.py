"""Unit tests for similarity scoring and deduplication."""

from app.services.similarity import (
    best_match,
    dedup_batch,
    filter_against_existing,
    similarity_level,
    similarity_score,
)


class TestSimilarityScore:
    def test_identical_texts(self):
        assert similarity_score("What is Python?", "What is Python?") == 1.0

    def test_case_insensitive(self):
        assert similarity_score("WHAT IS PYTHON?", "what is python?") == 1.0

    def test_unrelated_texts_score_low(self):
        score = similarity_score(
            "What is the boiling point of water?",
            "Who won the 1983 cricket world cup?",
        )
        assert score < 0.4

    def test_paraphrase_scores_high(self):
        score = similarity_score(
            "What is the capital city of France?",
            "What is the capital of France?",
        )
        assert score > 0.8

    def test_empty_input(self):
        assert similarity_score("", "anything") == 0.0


class TestDedupBatch:
    def test_removes_near_duplicates(self):
        mcqs = [
            {"question": "What is the capital of France?", "correct_answer": "Paris"},
            {"question": "What is the capital city of France?", "correct_answer": "Paris"},
            {"question": "How many planets orbit the Sun?", "correct_answer": "Eight"},
        ]
        result = dedup_batch(mcqs, threshold=0.85)
        assert len(result) == 2
        assert result[0]["question"] == "What is the capital of France?"

    def test_keeps_distinct_questions(self):
        mcqs = [
            {"question": "What is TCP?", "correct_answer": "A transport protocol"},
            {"question": "What is HTTP?", "correct_answer": "An application protocol"},
        ]
        assert len(dedup_batch(mcqs, threshold=0.85)) == 2


class TestFilterAgainstExisting:
    def test_drops_db_duplicates(self):
        new = [{"question": "What is the capital of France?", "correct_answer": "Paris"}]
        existing = [(1, "What is the capital of France?", "Paris")]
        kept, removed = filter_against_existing(new, existing, threshold=0.85)
        assert kept == [] and removed == 1


class TestBestMatch:
    def test_finds_closest(self):
        existing = [
            (1, "What is TCP?", "Transport protocol"),
            (2, "What is the capital of France?", "Paris"),
        ]
        match_id, score = best_match("What is the capital of France?", "Paris", existing)
        assert match_id == 2 and score > 0.9

    def test_empty_existing(self):
        assert best_match("Anything?", "x", []) == (None, 0.0)


class TestSimilarityLevel:
    def test_levels(self):
        assert similarity_level(0.95) == "HIGH"
        assert similarity_level(0.85) == "MEDIUM"
        assert similarity_level(0.75) == "LOW"
