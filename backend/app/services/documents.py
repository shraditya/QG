"""Document storage and text extraction.

Files are stored on disk under a UUID name; extracted text is persisted on
the Document row at upload time so later reads and generation context never
re-parse the file. Images go through Groq Vision OCR when GROQ_API_KEY is
configured; otherwise they upload with an explanatory extraction_error.
"""

import logging
import uuid
from io import BytesIO
from pathlib import Path

from fastapi import UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.db.models import Document
from app.repositories.document import DocumentRepository
from app.services import ocr

logger = logging.getLogger(__name__)

_CHUNK_CHARS = 1000  # legacy upload responses report ~1000-char chunks


class DocumentError(Exception):
    """Upload/extraction failure with a user-facing message."""


class DocumentService:
    def __init__(self, session: AsyncSession, settings: Settings):
        self.session = session
        self.settings = settings
        self.repo = DocumentRepository(session)

    async def save_upload(self, file: UploadFile) -> tuple[Document, int]:
        """Store the file, extract text, persist. Returns (document, chunks)."""
        content = await file.read()
        return await self._store(content, file.filename or "upload", file.content_type)

    async def _store(
        self, content: bytes, original_name: str, mimetype: str | None
    ) -> tuple[Document, int]:
        extension = Path(original_name).suffix.lower()
        if extension not in self.settings.allowed_upload_extensions:
            allowed = ", ".join(sorted(self.settings.allowed_upload_extensions))
            raise DocumentError(f"Unsupported file type '{extension}'. Allowed: {allowed}")
        if len(content) > self.settings.max_upload_bytes:
            raise DocumentError(f"File exceeds {self.settings.max_upload_mb} MB limit")
        if not content:
            raise DocumentError("Uploaded file is empty")

        stored_name = f"{uuid.uuid4().hex}{extension}"
        upload_dir = self.settings.upload_dir
        upload_dir.mkdir(parents=True, exist_ok=True)
        (upload_dir / stored_name).write_bytes(content)

        if extension in (".jpg", ".jpeg", ".png"):
            text, extraction_error = await ocr.extract_image_text(
                content, extension, self.settings
            )
        else:
            text, extraction_error = _extract_text(content, extension)

        document = Document(
            original_filename=original_name,
            stored_filename=stored_name,
            filepath_relative=stored_name,
            mimetype=mimetype,
            extracted_text=text or None,
            extraction_error=extraction_error,
        )
        self.repo.add(document)
        await self.session.commit()

        num_chunks = (len(text) + _CHUNK_CHARS - 1) // _CHUNK_CHARS if text else 0
        return document, num_chunks

    async def save_chunk(self, upload_id: str, chunk_index: int, content: bytes) -> None:
        """Store one chunk of a large upload under a temp directory."""
        chunk_dir = self._chunk_dir(upload_id)
        chunk_dir.mkdir(parents=True, exist_ok=True)
        (chunk_dir / str(chunk_index)).write_bytes(content)

    async def complete_chunked_upload(
        self, upload_id: str, filename: str, mimetype: str | None, total_chunks: int
    ) -> tuple[Document, int]:
        """Reassemble chunks in order and process like a normal upload."""
        chunk_dir = self._chunk_dir(upload_id)
        parts: list[bytes] = []
        for index in range(total_chunks):
            chunk_path = chunk_dir / str(index)
            if not chunk_path.exists():
                raise DocumentError(f"Missing chunk {index} for upload {upload_id}")
            parts.append(chunk_path.read_bytes())

        content = b"".join(parts)
        for chunk_path in chunk_dir.iterdir():
            chunk_path.unlink()
        chunk_dir.rmdir()

        return await self._store(content, filename, mimetype)

    def get_pages(self, document: Document) -> list[dict]:
        """Per-page content for the document viewer (PDF: one entry per page)."""
        path = self.settings.upload_dir / document.stored_filename
        extension = Path(document.original_filename).suffix.lower()
        if extension == ".pdf" and path.exists():
            from pypdf import PdfReader

            reader = PdfReader(path)
            return [
                {"page": i + 1, "content": page.extract_text() or ""}
                for i, page in enumerate(reader.pages)
            ]
        return [{"page": 1, "content": document.extracted_text or ""}]

    def _chunk_dir(self, upload_id: str) -> Path:
        # Sanitize: upload_id becomes a directory name.
        safe_id = "".join(c for c in upload_id if c.isalnum() or c in "-_")[:64]
        if not safe_id:
            raise DocumentError("Invalid upload ID")
        return self.settings.upload_dir / "temp_chunks" / safe_id

    async def delete(self, document: Document) -> None:
        file_path = self.settings.upload_dir / document.stored_filename
        await self.repo.delete(document)
        await self.session.commit()
        try:
            file_path.unlink(missing_ok=True)
        except OSError as exc:  # DB row is gone; orphan file is non-fatal
            logger.warning("Could not remove file %s: %s", file_path, exc)


def _extract_text(content: bytes, extension: str) -> tuple[str, str | None]:
    """Returns (text, error). Empty text with no error means nothing to extract."""
    if extension in (".txt", ".md"):
        try:
            return content.decode("utf-8", errors="replace").strip(), None
        except Exception as exc:
            return "", f"Text decode failed: {exc}"

    if extension == ".pdf":
        try:
            from pypdf import PdfReader

            reader = PdfReader(BytesIO(content))
            pages = [page.extract_text() or "" for page in reader.pages]
            return "\n\n".join(pages).strip(), None
        except Exception as exc:
            return "", f"PDF extraction failed: {exc}"

    # Images are handled by the OCR service before reaching this point.
    return "", None
