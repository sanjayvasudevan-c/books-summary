"""FastAPI dependency seams for the CMS routes (tests override these)."""
from __future__ import annotations

import os

from fastapi import Depends, HTTPException

from app.cms.store import CmsStore
from app.packs.publisher import GcsPackStorage, PackStorage, Publisher
from app.settings import Settings, get_settings


def get_store(settings: Settings = Depends(get_settings)) -> CmsStore:
    from app.cms.firestore_store import FirestoreStore  # lazy: needs google-cloud-firestore

    emulator = bool(os.environ.get("FIRESTORE_EMULATOR_HOST"))
    if not emulator and settings.app_env != "prod":
        raise HTTPException(status_code=503, detail="store_not_configured")
    return FirestoreStore(settings.gcp_project or os.environ.get("GCLOUD_PROJECT", "demo-library"), emulator)


def get_pack_storage(settings: Settings = Depends(get_settings)) -> PackStorage:
    if not settings.packs_bucket:
        raise HTTPException(status_code=503, detail="storage_not_configured")
    from google.cloud import storage as gcs

    host = os.environ.get("FIREBASE_STORAGE_EMULATOR_HOST")
    if host:
        from google.auth.credentials import AnonymousCredentials

        os.environ.setdefault("STORAGE_EMULATOR_HOST", f"http://{host}")
        client = gcs.Client(project=settings.gcp_project or "demo-library", credentials=AnonymousCredentials())
    else:
        client = gcs.Client(project=settings.gcp_project or None)
    return GcsPackStorage(client.bucket(settings.packs_bucket), settings.packs_bucket, host)


def get_publisher(store: CmsStore = Depends(get_store), storage: PackStorage = Depends(get_pack_storage)) -> Publisher:
    return Publisher(store, storage)


def get_cms_service(store: CmsStore = Depends(get_store), publisher: Publisher = Depends(get_publisher)):
    from app.cms.service import CmsService

    return CmsService(store, publisher)
