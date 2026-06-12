"""In-process generation progress store, polled by the frontend every 2s.

State is intentionally in-memory (single-process deployment, same as the
legacy app): progress is transient UI feedback, not durable data. Swap for
Redis if the backend ever runs multiple replicas.
"""

import asyncio
import time
from dataclasses import asdict, dataclass, field

_STALE_AFTER_SECONDS = 3600


@dataclass
class SessionProgress:
    accepted: int = 0
    target: int = 0
    subtopic: str = ""
    plans_remaining: int = 0
    phase: str = ""
    done: bool = False
    updated_at: float = field(default_factory=time.monotonic, repr=False)


class ProgressStore:
    def __init__(self) -> None:
        self._sessions: dict[str, SessionProgress] = {}
        self._lock = asyncio.Lock()

    async def update(self, session_id: str, **fields) -> None:
        async with self._lock:
            self._evict_stale()
            progress = self._sessions.setdefault(session_id, SessionProgress())
            for key, value in fields.items():
                setattr(progress, key, value)
            progress.updated_at = time.monotonic()

    async def get(self, session_id: str) -> dict:
        async with self._lock:
            progress = self._sessions.get(session_id, SessionProgress())
            data = asdict(progress)
            data.pop("updated_at", None)
            return data

    def _evict_stale(self) -> None:
        cutoff = time.monotonic() - _STALE_AFTER_SECONDS
        stale = [sid for sid, p in self._sessions.items() if p.updated_at < cutoff]
        for sid in stale:
            del self._sessions[sid]


progress_store = ProgressStore()
