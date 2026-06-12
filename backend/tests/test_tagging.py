"""Unit tests for the heuristic Bloom fallback classifier."""

from app.services.tagging import heuristic_bloom


class TestHeuristicBloom:
    def test_recall_question(self):
        assert heuristic_bloom("What is the capital of France?") == "Remember"

    def test_understand_question(self):
        assert heuristic_bloom("How does TCP establish a connection?") == "Understand"

    def test_apply_question(self):
        assert heuristic_bloom("How would you configure a firewall for X?") == "Apply"

    def test_analyze_question(self):
        assert heuristic_bloom("What is the difference between TCP and UDP?") == "Analyze"

    def test_evaluate_question(self):
        assert heuristic_bloom("Which is best when latency matters most?") == "Evaluate"

    def test_create_question(self):
        # "design" outranks "how would": designing something is Create-level.
        assert heuristic_bloom("How would you design a rate limiter?") == "Create"
        assert heuristic_bloom("Design a schema for an e-commerce site.") == "Create"
