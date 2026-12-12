"""Hub pack rows: published clubs plus the published posts of published clubs."""
from __future__ import annotations

from typing import Iterable

from .content import _published, strip


def hub_rows(clubs: Iterable[dict], posts: Iterable[dict]) -> list[dict]:
    live = _published(clubs)
    ids = {c["id"] for c in live}
    rows = [{"kind": "club", **strip(c)} for c in live]
    rows += [{**strip(p, drop=("kind",)), "kind": p.get("kind", "article")} for p in _published(posts) if p.get("clubId") in ids]
    return sorted(rows, key=lambda r: (r["kind"], r["id"]))
