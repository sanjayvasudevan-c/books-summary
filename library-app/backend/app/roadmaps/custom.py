"""POST /v1/roadmaps/custom-stage: a student adds a private stage and gets library books for it at once."""
from __future__ import annotations

import re
import uuid
from datetime import datetime, timezone

from app.catalog.model import dept_slug
from app.roadmaps import ratelimit
from app.roadmaps.service import cached_corpus
from app.roadmaps.suggest import suggest_stage

MAX_PER_ROADMAP = 5
MAX_TITLE = 60
PER_MINUTE = 6
PER_DAY = 30
_BAD = re.compile(r"[<>\x00-\x1f\x7f]")


class CustomStageError(Exception):
    def __init__(self, code: str, status: int, **extra) -> None:
        super().__init__(code)
        self.code, self.status, self.extra = code, status, extra


def clean_title(raw) -> str:
    t = re.sub(r"\s+", " ", raw).strip() if isinstance(raw, str) else ""
    if len(t) < 2 or len(t) > MAX_TITLE or _BAD.search(t) or not re.search(r"[A-Za-z0-9]", t):
        raise CustomStageError("title_invalid", 422)
    return t


def progress_ref(uid: str) -> tuple[str, str]:
    return f"users/{uid}/private", "roadmapProgress"


def _availability(store, corpus, ids: list[str]) -> dict[str, dict]:
    docs: dict[str, dict] = {}
    out: dict[str, dict] = {}
    for tid in ids:
        t = corpus.titles[tid]
        dept = dept_slug(t.depts[0]) if t.depts else ""
        if dept and dept not in docs:
            docs[dept] = store.get("availability", dept) or {}
        d = docs.get(dept, {})
        out[tid] = {"available": (d.get("counts") or {}).get(tid, 0), "backOn": (d.get("backOn") or {}).get(tid)}
    return out


def add_custom_stage(store, publisher, uid: str, roadmap_id: str, title, after_stage_id, now: datetime) -> dict:
    title = clean_title(title)
    rm = store.get("roadmaps", roadmap_id) if isinstance(roadmap_id, str) and roadmap_id else None
    if rm is None or rm.get("status") != "published":
        raise CustomStageError("roadmap_not_found", 404)
    stage_ids = {s.get("id") for s in rm.get("stages") or []}
    if after_stage_id is not None and after_stage_id not in stage_ids:
        raise CustomStageError("after_stage_invalid", 422)
    corpus = cached_corpus(publisher)
    if corpus is None:
        raise CustomStageError("suggestions_unavailable", 503)

    col, doc_id = progress_ref(uid)
    have = (((store.get(col, doc_id) or {}).get("roadmaps") or {}).get(roadmap_id) or {}).get("custom") or []
    if len(have) >= MAX_PER_ROADMAP:  # refused before it costs a rate-limit token or a computation
        raise CustomStageError("custom_stage_limit", 409, max=MAX_PER_ROADMAP)

    now_s = now.timestamp()
    try:
        ratelimit.hit(store, uid, "custom-stage-min", PER_MINUTE, 60, now_s)
        ratelimit.hit(store, uid, "custom-stage-day", PER_DAY, 86400, now_s)
    except ratelimit.RateLimited as exc:
        raise CustomStageError("rate_limited", 429, retryAfter=exc.retry_after) from exc

    topics = corpus.resolve_topics(title)
    probe = {"title": title, "description": "", "topics": topics}
    res = suggest_stage(probe, corpus, now.year, topics=topics)
    resources = []
    for slug in topics:
        resources += [r for r in (corpus.topic_rows.get(slug) or {}).get("freeResources") or [] if r not in resources]
    stage = {"id": "c-" + uuid.uuid4().hex[:8], "title": title, "afterStageId": after_stage_id, "topics": topics,
             "suggestedTitleIds": res.suggested, "coverage": res.coverage, "freeResources": resources[:5],
             "createdAt": now.astimezone(timezone.utc).isoformat(timespec="seconds")}

    def tx(t):
        col, doc_id = progress_ref(uid)
        doc = t.get(col, doc_id) or {}
        rms = dict(doc.get("roadmaps") or {})
        mine = dict(rms.get(roadmap_id) or {})
        custom = list(mine.get("custom") or [])
        if len(custom) >= MAX_PER_ROADMAP:
            raise CustomStageError("custom_stage_limit", 409, max=MAX_PER_ROADMAP)
        mine["custom"] = [*custom, stage]
        mine["lastActiveAt"] = stage["createdAt"]
        t.set(col, doc_id, {**doc, "roadmaps": {**rms, roadmap_id: mine}})

    store.transaction(tx)
    avail = _availability(store, corpus, res.suggested)
    books = [{"id": tid, "title": corpus.titles[tid].title, "authors": corpus.titles[tid].authors, "year": corpus.titles[tid].year,
              "copies": corpus.titles[tid].copies, **avail[tid]} for tid in res.suggested]
    return {"stage": stage, "books": books,
            "request": {"title": title, "topic": topics[0] if topics else None, "roadmapStageRef": f"{roadmap_id}/{stage['id']}"}
            if res.coverage in ("none", "dated") else None}
