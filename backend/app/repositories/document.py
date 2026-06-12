"""Document data access."""

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Document, Topic


class DocumentRepository:
    def __init__(self, session: AsyncSession):
        self.session = session

    async def get(self, document_id: int) -> Document | None:
        return await self.session.get(Document, document_id)

    async def list_by_ids(self, ids: list[int]) -> list[Document]:
        if not ids:
            return []
        stmt = select(Document).where(Document.id.in_(ids))
        return list((await self.session.execute(stmt)).scalars().all())

    async def paginate(
        self, page: int, limit: int, search: str | None = None
    ) -> tuple[list[tuple[Document, str | None]], int]:
        """Return ((document, topic_name) rows, total_count) for a page."""
        base = select(Document)
        if search:
            base = base.where(Document.original_filename.ilike(f"%{search}%"))

        count_stmt = select(func.count()).select_from(base.subquery())
        total = (await self.session.execute(count_stmt)).scalar_one()

        stmt = (
            select(Document, Topic.name)
            .outerjoin(Topic, Document.topic_id == Topic.id)
            .order_by(Document.uploaded_at.desc())
            .offset((page - 1) * limit)
            .limit(limit)
        )
        if search:
            stmt = stmt.where(Document.original_filename.ilike(f"%{search}%"))

        rows = (await self.session.execute(stmt)).all()
        return [(doc, topic_name) for doc, topic_name in rows], total

    def add(self, document: Document) -> None:
        self.session.add(document)

    async def delete(self, document: Document) -> None:
        await self.session.delete(document)
