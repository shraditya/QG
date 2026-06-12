"""Tests for diagram/reasoning MCQ parsing and validation."""

from app.services.diagram import _parse_diagram_response, _validate_diagram_mcq, VALID_DIAGRAM_STYLES


class TestParseDiagramResponse:
    def test_valid_json(self):
        raw = '''{"mcqs": [{"category": "Code", "question": "What does this code print?", "diagramType": "code", "diagramCode": "print(42)", "options": ["41", "42", "43", "44"], "answer": 1, "explanation": "The code prints 42."}]}'''
        mcqs = _parse_diagram_response(raw)
        assert len(mcqs) == 1
        assert mcqs[0]["question"] == "What does this code print?"
        assert mcqs[0]["correct_answer"] == "42"
        assert mcqs[0]["diagram_code"] == "print(42)"
        assert mcqs[0]["diagram_type"] == "code"

    def test_markdown_fences(self):
        raw = '```json\n{"mcqs": [{"category": "Flowchart", "question": "Test?", "diagramType": "mermaid", "diagramCode": "A-->B", "options": ["X","Y","Z","W"], "answer": 0, "explanation": "Test."}]}\n```'
        mcqs = _parse_diagram_response(raw)
        assert len(mcqs) == 1
        assert mcqs[0]["correct_answer"] == "X"

    def test_questions_field(self):
        raw = '''{"questions": [{"question": "Q?", "options": ["A","B","C","D"], "correct_answer": "A", "explanation": "E.", "diagram_type": "sql", "diagram_code": "SELECT 1"}]}'''
        mcqs = _parse_diagram_response(raw)
        assert len(mcqs) == 1
        assert mcqs[0]["question"] == "Q?"

    def test_garbage_response(self):
        mcqs = _parse_diagram_response("not json at all")
        assert len(mcqs) == 0

    def test_empty_response(self):
        mcqs = _parse_diagram_response("")
        assert len(mcqs) == 0


class TestValidateDiagramMcq:
    def test_valid_passes(self):
        mcq = {
            "question": "What prints?",
            "options": ["A", "B", "C", "D"],
            "correct_answer": "A",
            "explanation": "Because.",
            "diagram_type": "code",
            "diagram_code": "print(1)",
        }
        assert _validate_diagram_mcq(mcq, "Code")

    def test_fails_on_no_question(self):
        assert not _validate_diagram_mcq({"options": ["A", "B", "C", "D"], "correct_answer": "A", "diagram_code": "x"}, "Code")

    def test_fails_on_wrong_option_count(self):
        mcq = {"question": "Q?", "options": ["A", "B"], "correct_answer": "A", "diagram_code": "x"}
        assert not _validate_diagram_mcq(mcq, "Code")

    def test_fails_on_no_diagram_code(self):
        mcq = {"question": "Q?", "options": ["A", "B", "C", "D"], "correct_answer": "A", "diagram_code": ""}
        assert not _validate_diagram_mcq(mcq, "Code")

    def test_fails_on_answer_not_in_options(self):
        mcq = {"question": "Q?", "options": ["A", "B", "C", "D"], "correct_answer": "X", "diagram_code": "x"}
        assert not _validate_diagram_mcq(mcq, "Code")


class TestValidStyles:
    def test_all_styles_present(self):
        assert "code_trace" in VALID_DIAGRAM_STYLES
        assert "flowchart_trace" in VALID_DIAGRAM_STYLES
        assert "sql_query" in VALID_DIAGRAM_STYLES
        assert "wireframe_analysis" in VALID_DIAGRAM_STYLES
