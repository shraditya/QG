"""Document upload (single + chunked) and management endpoints."""

import math
from typing import Annotated

from fastapi import APIRouter, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel

from app.api.deps import AppSettings, DbSession
from app.repositories.document import DocumentRepository
from app.schemas.document import (
    DocumentContent,
    DocumentOut,
    PaginatedDocuments,
    Pagination,
    UploadResponse,
)
from app.services.documents import DocumentError, DocumentService

router = APIRouter(tags=["documents"])


@router.post("/upload", response_model=UploadResponse)
async def upload_document(
    file: UploadFile, session: DbSession, settings: AppSettings
) -> UploadResponse:
    service = DocumentService(session, settings)
    try:
        document, num_chunks = await service.save_upload(file)
    except DocumentError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return UploadResponse(
        message="Document uploaded successfully",
        document_id=document.id,
        original_filename=document.original_filename,
        num_chunks_added=num_chunks,
    )


@router.post("/upload/chunk")
async def upload_chunk(
    session: DbSession,
    settings: AppSettings,
    file: UploadFile,
    chunkIndex: Annotated[int, Form()],
    uploadId: Annotated[str, Form()],
) -> dict:
    """Receive one chunk of a large file (legacy chunked-upload protocol)."""
    service = DocumentService(session, settings)
    try:
        await service.save_chunk(uploadId, chunkIndex, await file.read())
    except DocumentError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"status": "received"}


class CompleteUploadRequest(BaseModel):
    uploadId: str
    filename: str
    mimetype: str | None = None
    totalChunks: int


@router.post("/upload/complete", response_model=UploadResponse)
async def complete_chunked_upload(
    payload: CompleteUploadRequest, session: DbSession, settings: AppSettings
) -> UploadResponse:
    service = DocumentService(session, settings)
    try:
        document, num_chunks = await service.complete_chunked_upload(
            payload.uploadId, payload.filename, payload.mimetype, payload.totalChunks
        )
    except DocumentError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return UploadResponse(
        message="Document uploaded successfully",
        document_id=document.id,
        original_filename=document.original_filename,
        num_chunks_added=num_chunks,
    )


@router.get("/documents/{document_id}/original")
async def get_document_original(
    document_id: int, session: DbSession, settings: AppSettings
) -> dict:
    """Parsed per-page content (legacy document viewer endpoint)."""
    document = await DocumentRepository(session).get(document_id)
    if document is None:
        raise HTTPException(status_code=404, detail="Document not found")
    pages = DocumentService(session, settings).get_pages(document)
    return {
        "document_id": document_id,
        "filename": document.original_filename,
        "pages": pages,
    }


@router.get("/documents", response_model=PaginatedDocuments)
async def list_documents(
    session: DbSession,
    page: int = 1,
    limit: int = 10,
    search: str | None = None,
) -> PaginatedDocuments:
    page = max(1, page)
    limit = min(max(1, limit), 100)
    rows, total = await DocumentRepository(session).paginate(page, limit, search)
    return PaginatedDocuments(
        documents=[DocumentOut.from_model(doc, topic_name) for doc, topic_name in rows],
        pagination=Pagination(
            current_page=page,
            total_pages=max(1, math.ceil(total / limit)),
            total_count=total,
        ),
    )


@router.get("/documents/{document_id}/content", response_model=DocumentContent)
async def get_document_content(document_id: int, session: DbSession) -> DocumentContent:
    document = await DocumentRepository(session).get(document_id)
    if document is None:
        raise HTTPException(status_code=404, detail="Document not found")
    if document.extraction_error:
        raise HTTPException(status_code=422, detail=document.extraction_error)
    return DocumentContent(
        document_id=document.id,
        original_filename=document.original_filename,
        content=document.extracted_text or "",
    )


@router.get("/documents/{document_id}/file")
async def download_document(
    document_id: int, session: DbSession, settings: AppSettings
) -> FileResponse:
    document = await DocumentRepository(session).get(document_id)
    if document is None:
        raise HTTPException(status_code=404, detail="Document not found")
    path = settings.upload_dir / document.stored_filename
    if not path.exists():
        raise HTTPException(status_code=404, detail="Stored file is missing")
    return FileResponse(path, filename=document.original_filename, media_type=document.mimetype)


@router.delete("/documents/{document_id}")
async def delete_document(
    document_id: int, session: DbSession, settings: AppSettings
) -> dict:
    repo = DocumentRepository(session)
    document = await repo.get(document_id)
    if document is None:
        raise HTTPException(status_code=404, detail="Document not found")
    await DocumentService(session, settings).delete(document)
    return {"message": "Document deleted"}
