"""Pack row builders for published CMS content (pure; students read these packs, never the collections)."""
from __future__ import annotations

from typing import Iterable

ADMIN_FIELDS = {
    "status", "version", "updatedBy", "updatedAt", "publishAt", "importedFrom", "importedAt", "isMock",
    "unpublishedAt", "scheduleError", "createdAt", "createdBy", "publishedBy", "publishedHash",
}


def strip(doc: dict, *, drop: Iterable[str] = ()) -> dict:
    row = {k: v for k, v in doc.items() if k not in ADMIN_FIELDS and k not in drop}
    if doc.get("isMock"):
        row["sample"] = True
    return row


def _published(docs: Iterable[dict]) -> list[dict]:
    return [d for d in docs if d.get("status") == "published"]


def build_pack(kind: str, rows: list[dict]) -> dict:
    return {"schema": 1, "kind": kind, "rows": rows}


def content_rows(docs: Iterable[dict]) -> list[dict]:
    return [strip(d, drop=("chapters",)) for d in sorted(_published(docs), key=lambda d: d["titleId"])]


def chapters_rows(docs: Iterable[dict]) -> list[dict]:
    return [{"titleId": d["titleId"], "chapters": d["chapters"]}
            for d in sorted(_published(docs), key=lambda d: d["titleId"]) if d.get("chapters")]


def topics_rows(docs: Iterable[dict]) -> list[dict]:
    return [strip(d) for d in sorted(_published(docs), key=lambda d: d["slug"])]


def reels_rows(docs: Iterable[dict]) -> list[dict]:
    return [strip(d) for d in sorted(_published(docs), key=lambda d: d["id"])]


def roadmaps_rows(docs: Iterable[dict]) -> list[dict]:
    return [strip(d) for d in sorted(_published(docs), key=lambda d: (d.get("order", 0), d["slug"]))]


def weekly_rows(issue: dict | None) -> list[dict]:
    return [strip(issue)] if issue and issue.get("status") == "published" else []
