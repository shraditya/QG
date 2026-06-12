"""Topic data access."""

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Topic


class TopicRepository:
    def __init__(self, session: AsyncSession):
        self.session = session

    async def list(self) -> list[Topic]:
        stmt = select(Topic).order_by(Topic.name)
        return list((await self.session.execute(stmt)).scalars().all())

    async def get_by_name(self, name: str) -> Topic | None:
        stmt = select(Topic).where(Topic.name == name)
        return (await self.session.execute(stmt)).scalar_one_or_none()

    async def get_or_create(self, name: str) -> Topic:
        topic = await self.get_by_name(name)
        if topic is None:
            topic = Topic(name=name)
            self.session.add(topic)
            await self.session.flush()
        return topic
