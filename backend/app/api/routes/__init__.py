"""Route registration. Paths are kept identical to the legacy Flask app so
the existing frontend and nginx proxy work without changes."""

from fastapi import APIRouter

from app.api.routes import (
    assignments,
    auditlogs,
    documents,
    generation,
    glams,
    health,
    questions,
    topics,
)

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(topics.router)
api_router.include_router(questions.router)
api_router.include_router(generation.router)
api_router.include_router(documents.router)
api_router.include_router(auditlogs.router)
api_router.include_router(assignments.router)
api_router.include_router(glams.router)
