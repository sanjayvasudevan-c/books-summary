"""FastAPI seams for the library-ops routes (tests override these)."""
from __future__ import annotations

from datetime import datetime, timezone

from fastapi import Depends

from app.cms.deps import get_store
from app.ops.notify import Notifier, StoreNotifier
from app.settings import Settings, get_settings


def get_now() -> datetime:
    return datetime.now(timezone.utc)


def get_notifier(store=Depends(get_store), settings: Settings = Depends(get_settings), now=Depends(get_now)) -> Notifier:
    return StoreNotifier(store, lambda: datetime.now(timezone.utc).isoformat(), settings.brevo_api_key, settings.mail_sender)
