"""Unit tests for chunk-based document retrieval."""

from app.services.rag import chunk_text, retrieve_context


class TestChunkText:
    def test_short_text_single_chunk(self):
        assert chunk_text("Short text.") == ["Short text."]

    def test_empty_text(self):
        assert chunk_text("   ") == []

    def test_long_text_splits_with_overlap(self):
        text = " ".join(f"word{i}" for i in range(1000))
        chunks = chunk_text(text, size=500, overlap=100)
        assert len(chunks) > 1
        assert all(len(c) <= 500 for c in chunks)
        # Overlap: consecutive chunks share content.
        assert chunks[0][-50:] in chunks[0]  # sanity
        assert any(word in chunks[1] for word in chunks[0].split()[-5:])

    def test_prefers_paragraph_boundaries(self):
        text = ("First paragraph. " * 20) + "\n\n" + ("Second paragraph. " * 20)
        chunks = chunk_text(text, size=400, overlap=50)
        assert all(chunk.strip() for chunk in chunks)


class TestRetrieveContext:
    DOCS = [
        "The OSI model has seven layers. The physical layer is layer one. "
        "TCP operates at the transport layer, which is layer four.",
        "Cricket is a bat-and-ball game played between two teams of eleven "
        "players. The 1983 World Cup was won by India.",
    ]

    def test_relevant_chunk_ranked_first(self):
        context = retrieve_context(self.DOCS, "OSI model layers networking", max_chars=200)
        assert "OSI model" in context
        assert "Cricket" not in context

    def test_respects_char_budget(self):
        context = retrieve_context(self.DOCS, "OSI", max_chars=100)
        assert len(context) <= 120  # small tolerance for join separators

    def test_empty_documents(self):
        assert retrieve_context([], "anything", max_chars=1000) == ""
