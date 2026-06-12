"""GLAMS integration endpoints (admin verification, categories, import)."""

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from app.api.deps import AppSettings, DbSession
from app.db.models import utcnow
from app.services import glams
from app.services.glams import GlamsError

router = APIRouter(tags=["glams"])


class GlamsImportRequest(BaseModel):
    categoryId: str = Field(min_length=1)
    questionIds: list[int] = Field(min_length=1)
    categoryName: str = "Unknown"


@router.get("/admin/verify-token")
@router.post("/admin/verify-token")
async def verify_token(request: Request, settings: AppSettings) -> dict:
    auth_header = request.headers.get("Authorization", "")
    session_id = request.headers.get("sessionId") or request.headers.get("sessionid")
    access_token = auth_header[7:] if auth_header.startswith("Bearer ") else None

    is_admin, message, admin_info = await glams.verify_admin(settings, access_token, session_id)
    body = {
        "isAdmin": is_admin,
        "message": message,
        "timestamp": utcnow().isoformat() + "Z",
        "admin_info": admin_info if is_admin else None,
    }
    if not is_admin:
        raise HTTPException(status_code=401, detail=body["message"])
    return body


@router.get("/integrations/glams/categories")
async def glams_categories(settings: AppSettings) -> list:
    try:
        return await glams.fetch_categories(settings)
    except GlamsError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc


@router.post("/integrations/glams/import")
async def glams_import(
    payload: GlamsImportRequest, session: DbSession, settings: AppSettings
) -> dict:
    try:
        return await glams.import_questions(
            session, settings, payload.categoryId, payload.questionIds, payload.categoryName
        )
    except GlamsError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
