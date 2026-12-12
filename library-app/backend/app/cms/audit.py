"""auditLog writes through the store port (server-only collection)."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone

from app.cms.store import CmsStore


def audit(store: CmsStore, entry: dict) -> None:
    at = datetime.now(timezone.utc).isoformat(timespec="seconds")
    store.set("auditLog", uuid.uuid4().hex, {**entry, "at": at})
