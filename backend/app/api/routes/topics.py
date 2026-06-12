"""Topic endpoints."""

from fastapi import APIRouter
from pydantic import BaseModel

from app.api.deps import DbSession
from app.repositories.topic import TopicRepository

router = APIRouter(tags=["topics"])


class TopicOut(BaseModel):
    id: int
    name: str


@router.get("/topics", response_model=list[TopicOut])
async def list_topics(session: DbSession) -> list[TopicOut]:
    topics = await TopicRepository(session).list()
    return [TopicOut(id=t.id, name=t.name) for t in topics]
