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
    return [strip(d, drop=("chapters", "chapterNotes")) for d in sorted(_published(docs), key=lambda d: d["titleId"])]


def chapters_rows(docs: Iterable[dict]) -> list[dict]:
    """One row per title with a contents list and/or chapter notes (V9a: notes ride in the lazy chapters pack)."""
    rows = []
    for d in sorted(_published(docs), key=lambda d: d["titleId"]):
        if not d.get("chapters") and not d.get("chapterNotes"):
            continue
        row = {"titleId": d["titleId"], "chapters": d.get("chapters") or []}
        if d.get("chapterNotes"):
            row["chapterNotes"] = d["chapterNotes"]
        rows.append(row)
    return rows


def topics_rows(docs: Iterable[dict]) -> list[dict]:
    return [strip(d) for d in sorted(_published(docs), key=lambda d: d["slug"])]


def reels_rows(docs: Iterable[dict]) -> list[dict]:
    return [strip(d) for d in sorted(_published(docs), key=lambda d: d["id"])]


def roadmaps_rows(docs: Iterable[dict]) -> list[dict]:
    return [strip(d) for d in sorted(_published(docs), key=lambda d: (d.get("order", 0), d["slug"]))]


def weekly_rows(issue: dict | None) -> list[dict]:
    return [strip(issue, drop=("candidates", "candidatesAt"))] if issue and issue.get("status") == "published" else []
