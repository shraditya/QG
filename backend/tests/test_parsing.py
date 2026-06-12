"""Unit tests for LLM response parsing and repair."""

import random

from app.services.parsing import (
    extract_json_object,
    extract_string_array,
    parse_mcq_response,
    shuffle_options,
    validate_mcq,
)

VALID_RESPONSE = """
{
  "questions": [
    {
      "difficulty": "easy",
      "question": "What is the capital of France?",
      "options": ["Paris", "London", "Berlin", "Madrid"],
      "correct_answer": "Paris",
      "explanation": "Paris is the capital of France."
    }
  ]
}
"""


class TestExtractJsonObject:
    def test_plain_json(self):
        assert extract_json_object('{"a": 1}') == {"a": 1}

    def test_markdown_fences(self):
        assert extract_json_object('```json\n{"a": 1}\n```') == {"a": 1}

    def test_leading_commentary(self):
        text = 'Sure! Here are your questions:\n{"questions": []}'
        assert extract_json_object(text) == {"questions": []}

    def test_trailing_comma_repair(self):
        assert extract_json_object('{"a": 1,}') == {"a": 1}

    def test_truncated_object_is_repaired(self):
        truncated = '{"questions": [{"question": "What is X?", "options": ["A", "B"]'
        result = extract_json_object(truncated)
        assert result is not None
        assert result["questions"][0]["question"] == "What is X?"

    def test_no_json_returns_none(self):
        assert extract_json_object("no json here") is None

    def test_braces_inside_strings_ignored(self):
        assert extract_json_object('{"a": "uses { and } freely"}') == {
            "a": "uses { and } freely"
        }


class TestValidateMcq:
    BASE = {
        "question": "What is 2 + 2?",
        "options": ["4", "5", "6", "7"],
        "correct_answer": "4",
        "explanation": "Basic arithmetic.",
        "difficulty": "easy",
    }

    def test_valid_question_passes(self):
        assert validate_mcq(self.BASE, num_options=4) is not None

    def test_answer_not_in_options_rejected(self):
        assert validate_mcq({**self.BASE, "correct_answer": "9"}, num_options=4) is None

    def test_case_insensitive_answer_is_normalized(self):
        result = validate_mcq({**self.BASE, "options": ["Four", "5", "6", "7"],
                               "correct_answer": "four"}, num_options=4)
        assert result is not None
        assert result["correct_answer"] == "Four"

    def test_wrong_option_count_rejected(self):
        assert validate_mcq({**self.BASE, "options": ["4", "5"]}, num_options=4) is None

    def test_duplicate_options_rejected(self):
        assert validate_mcq({**self.BASE, "options": ["4", "4", "6", "7"]}, num_options=4) is None

    def test_legacy_answer_field_accepted(self):
        item = {**self.BASE}
        item["answer"] = item.pop("correct_answer")
        assert validate_mcq(item, num_options=4) is not None

    def test_unknown_difficulty_defaults_to_medium(self):
        result = validate_mcq({**self.BASE, "difficulty": "extreme"}, num_options=4)
        assert result["difficulty"] == "medium"


class TestParseMcqResponse:
    def test_valid_response(self):
        valid, invalid = parse_mcq_response(VALID_RESPONSE, num_options=4)
        assert len(valid) == 1
        assert invalid == 0
        assert valid[0]["correct_answer"] == "Paris"

    def test_garbage_response(self):
        valid, invalid = parse_mcq_response("complete garbage", num_options=4)
        assert valid == [] and invalid == 0


class TestShuffleOptions:
    def test_correct_answer_preserved(self):
        mcq = {"question": "Q", "options": ["A", "B", "C", "D"], "correct_answer": "B"}
        shuffle_options(mcq, random.Random(42))
        assert mcq["correct_answer"] == "B"
        assert sorted(mcq["options"]) == ["A", "B", "C", "D"]


class TestExtractStringArray:
    def test_json_array(self):
        assert extract_string_array('["a", "b"]') == ["a", "b"]

    def test_fenced_array(self):
        assert extract_string_array('```json\n["a", "b"]\n```') == ["a", "b"]

    def test_numbered_list_fallback(self):
        assert extract_string_array("1. First topic\n2. Second topic") == [
            "First topic",
            "Second topic",
        ]
