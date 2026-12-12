"""Catalog pack content: one compact row per title (design-v2 section 3)."""
from __future__ import annotations

from typing import Iterable

COLS = ["id", "title", "authors", "year", "depts", "callNo", "copies", "issuable", "hasContent", "acc0", "sec", "topics"]


def build_catalog_pack(titles: Iterable[dict]) -> dict:
    ordered = sorted(titles, key=lambda t: t["id"])
    depts = sorted({d for t in ordered for d in t["departments"]})
    sections = sorted({t["section"] for t in ordered if t.get("section")})
    topics = sorted({e["slug"] for t in ordered for e in t.get("topics") or []})
    rows = []
    for t in ordered:
        rows.append([
            t["id"], t["title"], "; ".join(t["authors"]), t.get("year"),
            [depts.index(d) for d in t["departments"]], t.get("callNoClean"),
            t["copyCount"], t["issuableCount"], 1 if t["hasContent"] else 0,
            t.get("acc0") or 0, sections.index(t["section"]) if t.get("section") else -1,
            sorted(topics.index(e["slug"]) for e in t.get("topics") or []),
        ])
    # schema stays 1: the topics column and list are additive and older decoders ignore them
    return {"schema": 1, "depts": depts, "sections": sections, "topics": topics, "cols": COLS, "rows": rows}
