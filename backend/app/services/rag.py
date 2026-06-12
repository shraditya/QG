"""Document context retrieval.

Port of the legacy RAG behaviour without a vector database: documents are
split with the same chunking parameters the legacy text splitter used
(1500 chars, 300 overlap, paragraph-first boundaries), chunks are scored
against the query through the active similarity backend, and the best ones
are packed into the context budget. With SIMILARITY_BACKEND=embedding this
becomes true semantic retrieval, matching the legacy ChromaDB setup.
"""

import logging

from app.services.similarity import similarity_score

logger = logging.getLogger(__name__)

CHUNK_SIZE = 1500
CHUNK_OVERLAP = 300
_SEPARATORS = ("\n\n", "\n", ". ", " ")


def chunk_text(text: str, size: int = CHUNK_SIZE, overlap: int = CHUNK_OVERLAP) -> list[str]:
    """Split text into overlapping chunks, preferring natural boundaries."""
    text = text.strip()
    if len(text) <= size:
        return [text] if text else []

    chunks: list[str] = []
    start = 0
    while start < len(text):
        end = min(start + size, len(text))
        if end < len(text):
            # Walk back to the closest natural boundary within the window.
            window = text[start:end]
            for separator in _SEPARATORS:
                boundary = window.rfind(separator)
                if boundary > size // 2:
                    end = start + boundary + len(separator)
                    break
        chunk = text[start:end].strip()
        if chunk:
            chunks.append(chunk)
        if end >= len(text):
            break
        start = end - overlap
    return chunks


def retrieve_context(document_texts: list[str], query: str, max_chars: int) -> str:
    """Best chunks across all documents for the query, within max_chars."""
    chunks: list[str] = []
    for text in document_texts:
        chunks.extend(chunk_text(text))
    if not chunks:
        return ""

    scored = sorted(
        ((similarity_score(query, chunk), chunk) for chunk in chunks),
        key=lambda pair: pair[0],
        reverse=True,
    )

    selected: list[str] = []
    used = 0
    for _score, chunk in scored:
        if used + len(chunk) > max_chars:
            continue
        selected.append(chunk)
        used += len(chunk)
        if used >= max_chars * 0.9:
            break

    logger.info(
        "RAG: %d chunks -> %d selected (%d chars, top score %.3f)",
        len(chunks), len(selected), used, scored[0][0] if scored else 0.0,
    )
    return "\n\n".join(selected)
