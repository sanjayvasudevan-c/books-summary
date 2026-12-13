"""Librarian insights: search misses and not-held titles (counters, no uids), roadmap gaps, request totals."""
from __future__ import annotations

import re
from datetime import datetime

from app.roadmaps import ratelimit
from app.roadmaps.custom import CustomStageError as Err

MAX_TERMS = 20
MAX_KEYS = 500      # distinct keys kept per week and list; later new keys are dropped, existing ones still count
PER_DAY = 3


def week_id(now: datetime) -> str:
    y, w, _ = now.isocalendar()
    return f"{y}-W{w:02d}"


def clean_term(v) -> str | None:
    if not isinstance(v, str):
        return None
    t = re.sub(r"[^a-z0-9 ]+", " ", v.lower())
    t = re.sub(r"\s+", " ", t).strip()[:60].strip()
    return t if len(t) >= 2 and re.search(r"[a-z]", t) else None


def record(store, uid: str, terms, not_held, now: datetime) -> dict:
    if not isinstance(terms, list) or not isinstance(not_held, list) or len(terms) > MAX_TERMS or len(not_held) > MAX_TERMS:
        raise Err("too_many_terms", 422, max=MAX_TERMS)
    ok_terms = sorted({t for t in map(clean_term, terms) if t})
    ok_held = sorted({t for t in map(clean_term, not_held) if t})
    try:
        ratelimit.hit(store, uid, "insights-day", PER_DAY, 86400, now.timestamp())
    except ratelimit.RateLimited as exc:
        raise Err("rate_limited", 429, retryAfter=exc.retry_after) from exc
    wid = week_id(now)

    def tx(t):
        doc = t.get("insights", wid) or {"week": wid, "misses": {}, "notHeld": {}}
        for field_, items in (("misses", ok_terms), ("notHeld", ok_held)):
            cur = dict(doc.get(field_) or {})
            for term in items:
                if term in cur or len(cur) < MAX_KEYS:
                    cur[term] = cur.get(term, 0) + 1
            doc[field_] = cur
        doc["updatedAt"] = now.isoformat(timespec="seconds")
        t.set("insights", wid, doc)

    store.transaction(tx)
    return {"recorded": len(ok_terms) + len(ok_held)}


def summary(store, weeks: int = 8) -> dict:
    weeks = max(1, min(int(weeks), 26))
    docs = sorted(store.list("insights"), key=lambda d: d.get("week", d.get("id", "")), reverse=True)[:weeks]
    agg: dict[str, dict[str, int]] = {"misses": {}, "notHeld": {}}
    for d in docs:
        for f in agg:
            for k, n in (d.get(f) or {}).items():
                agg[f][k] = agg[f].get(k, 0) + int(n)
    top = lambda m: [{"term": k, "count": v} for k, v in sorted(m.items(), key=lambda kv: (-kv[1], kv[0]))[:100]]
    gaps = []
    for rm in sorted(store.list("roadmaps"), key=lambda r: r.get("slug", r["id"])):
        if rm.get("status") != "published":
            continue
        for st in rm.get("stages") or []:
            if st.get("coverage") in ("none", "dated", "thin"):
                gaps.append({"roadmap": rm.get("title"), "roadmapId": rm["id"], "stage": st.get("title"), "stageId": st.get("id"),
                             "coverage": st["coverage"], "topics": st.get("topics") or []})
    order = {"none": 0, "dated": 1, "thin": 2}
    gaps.sort(key=lambda g: (order[g["coverage"]], g["roadmap"] or "", g["stage"] or ""))
    reqs = store.list("bookRequests")
    by_status: dict[str, int] = {}
    for r in reqs:
        by_status[r.get("status", "open")] = by_status.get(r.get("status", "open"), 0) + 1
    return {"weeks": [d.get("week", d["id"]) for d in docs], "misses": top(agg["misses"]), "notHeld": top(agg["notHeld"]),
            "roadmapGaps": gaps, "requests": {"total": len(reqs), "byStatus": by_status}}
