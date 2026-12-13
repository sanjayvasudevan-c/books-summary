"""Hub pack rows: published clubs plus the published posts of published clubs."""
from __future__ import annotations

from typing import Iterable

from .content import _published, strip


def _https(url) -> bool:
    return isinstance(url, str) and url.lower().startswith("https://")


def _safe(row: dict) -> dict:
    """Owner-edited club docs reach the pack unvalidated, so never publish a non-https link (javascript:, data:, intent:, http:)."""
    if isinstance(row.get("links"), list):
        row["links"] = [l for l in row["links"] if isinstance(l, dict) and _https(l.get("url"))]
    for f in ("audioUrl", "linkUrl"):
        if f in row and not _https(row[f]):
            row[f] = ""
    return row


def hub_rows(clubs: Iterable[dict], posts: Iterable[dict]) -> list[dict]:
    live = _published(clubs)
    ids = {c["id"] for c in live}
    rows = [_safe({"kind": "club", **strip(c)}) for c in live]
    rows += [_safe({**strip(p, drop=("kind",)), "kind": p.get("kind", "article")}) for p in _published(posts) if p.get("clubId") in ids]
    return sorted(rows, key=lambda r: (r["kind"], r["id"]))
