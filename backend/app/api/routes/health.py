"""Health check."""

from fastapi import APIRouter
from sqlalchemy import text

from app.api.deps import DbSession

router = APIRouter(tags=["health"])


@router.get("/health")
async def health(session: DbSession) -> dict:
    await session.execute(text("SELECT 1"))
    return {"status": "ok", "database": "ok"}
