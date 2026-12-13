"""books-summary books.json entries -> titleContent documents (design 5.2: verified publishes, the rest is reviewed)."""
from __future__ import annotations

from app.cms.importers import ImportResult, import_items
from app.cms.service import CmsService

MAX_CHAPTERS = 80


def _chapter_notes(raw) -> list[dict]:
    """V9a: optional `chapter_notes: [{n|number, title, summary}]` -> chapterNotes (validation happens in the CMS)."""
    out = []
    for e in raw if isinstance(raw, list) else []:
        if isinstance(e, dict):
            out.append({"n": e.get("n", e.get("number")), "title": e.get("title"), "summary": e.get("summary")})
    return out


def books_json_to_title_content(entry: dict, title_ids: set[str] | None = None) -> tuple[dict, dict]:
    """Returns (titleContent value, report {droppedSimilar, chaptersCut})."""
    sim_raw = entry.get("similar_in_library") or []
    sim = [s["title_id"] if isinstance(s, dict) else s for s in sim_raw]
    kept = [s for s in sim if title_ids is None or s in title_ids]
    chapters = list(entry.get("chapters") or [])
    value = {
        "titleId": entry.get("title_id"), "summary": entry.get("summary"), "chapters": chapters[:MAX_CHAPTERS],
        "keyTopics": entry.get("key_topics") or [], "prerequisites": entry.get("prerequisites") or [],
        "difficulty": entry.get("difficulty"), "subjectsServed": entry.get("subjects_served") or [],
        "bestFor": entry.get("best_for"), "hook": entry.get("hook"), "moodTags": entry.get("mood_tags") or [],
        "hotspots": [{"concept": h.get("concept"), "angle": h.get("reel_angle")} for h in entry.get("hotspot_concepts") or []],
        "facts": entry.get("interesting_facts") or [], "similar": kept, "verification": entry.get("verification"),
        "editionNote": entry.get("edition_note"), "sources": entry.get("sources") or [],
    }
    notes = _chapter_notes(entry.get("chapter_notes"))
    if notes:
        value["chapterNotes"] = notes[:MAX_CHAPTERS]
    value = {k: v for k, v in value.items() if v not in (None, "")}
    return value, {"droppedSimilar": len(sim) - len(kept), "chaptersCut": max(0, len(chapters) - MAX_CHAPTERS)}


def import_books_json(service: CmsService, entries: list[dict], *, mode: str, actor: str, max_rows: int = 2000) -> ImportResult:
    title_ids = service._title_ids()
    values, dropped, cut = [], 0, 0
    for e in entries:
        if not isinstance(e, dict):
            values.append(e)
            continue
        v, rep = books_json_to_title_content(e, title_ids)
        values.append(v)
        dropped += rep["droppedSimilar"]
        cut += rep["chaptersCut"]
    res = import_items(
        service, "titleContent", values, mode=mode, actor=actor, max_rows=max_rows, imported_from="books-summary",
        status_of=lambda v: "draft" if v.get("verification") == "verified" else "needs_review",
        publish_filter=lambda d: d.get("verification") == "verified",
    )
    counts = {"verified": 0, "partial": 0, "unverified": 0}
    for v in values:
        if isinstance(v, dict) and v.get("verification") in counts:
            counts[v["verification"]] += 1
    res.extra.update({"droppedSimilar": dropped, "chaptersCut": cut, "verificationCounts": counts})
    return res
