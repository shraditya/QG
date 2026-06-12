"""Unit tests for the prompt template loader."""

import pytest
from jinja2 import UndefinedError

from app.prompts.loader import prompt_metadata, render_prompt


class TestMcqGenerationPrompt:
    def test_renders_with_required_variables(self):
        prompt = render_prompt(
            "mcq_generation", topic="Networking", num_questions=5, num_options=4
        )
        assert "Networking" in prompt
        assert "exactly 5 unique questions" in prompt
        assert "CONTEXT" not in prompt  # no document context supplied

    def test_document_context_block_included(self):
        prompt = render_prompt(
            "mcq_generation",
            topic="Networking",
            num_questions=5,
            num_options=4,
            document_context="OSI model has seven layers.",
            strict_document_only=True,
        )
        assert "OSI model has seven layers." in prompt
        assert "MUST come directly from the CONTEXT" in prompt

    def test_missing_required_variable_fails_loudly(self):
        with pytest.raises(UndefinedError):
            render_prompt("mcq_generation", topic="Networking")  # num_questions missing

    def test_metadata_exposes_version(self):
        meta = prompt_metadata("mcq_generation")
        assert meta["version"] == 2  # v2 added Bloom-level targeting
        assert "template" not in meta


class TestTopicDecompositionPrompt:
    def test_renders_with_exclusions(self):
        prompt = render_prompt(
            "topic_decomposition",
            topic="Solar System",
            num_subtopics=5,
            exclude=["Terrestrial Planets"],
        )
        assert "EXACTLY 5" in prompt
        assert "Terrestrial Planets" in prompt

    def test_unknown_template_raises(self):
        with pytest.raises(FileNotFoundError):
            render_prompt("does_not_exist", topic="x")
