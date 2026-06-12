"""Document schemas."""

from pydantic import BaseModel

from app.db.models import Document


class DocumentOut(BaseModel):
    id: int
    original_filename: str
    stored_filename: str
    filepath_relative: str
    mimetype: str | None = None
    uploaded_at: str
    topic_id: int | None = None
    topic_name: str | None = None
    extraction_error: str | None = None

    @classmethod
    def from_model(cls, doc: Document, topic_name: str | None = None) -> "DocumentOut":
        return cls(
            id=doc.id,
            original_filename=doc.original_filename,
            stored_filename=doc.stored_filename,
            filepath_relative=doc.filepath_relative,
            mimetype=doc.mimetype,
            uploaded_at=doc.uploaded_at.isoformat() + "Z",
            topic_id=doc.topic_id,
            topic_name=topic_name,
            extraction_error=doc.extraction_error,
        )


class Pagination(BaseModel):
    current_page: int
    total_pages: int
    total_count: int


class PaginatedDocuments(BaseModel):
    documents: list[DocumentOut]
    pagination: Pagination


class UploadResponse(BaseModel):
    message: str
    document_id: int
    original_filename: str
    num_chunks_added: int


class DocumentContent(BaseModel):
    document_id: int
    original_filename: str
    content: str
