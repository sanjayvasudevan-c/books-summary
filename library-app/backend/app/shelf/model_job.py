"""Learned department model and rule-change suggestions (design-v2 6.3, 6.4).

Pure functions. The nightly CLI (scripts/run_shelf_model.py) feeds them events and writes `shelfModel/dept` and
`shelfModel/suggestions`. Nothing here ever changes `config/shelfRules`: the admin applies a suggestion with one tap.
"""
from __future__ import annotations

import copy
import hashlib
from datetime import datetime, timedelta, timezone

from app.shelf.callno import call_key, normalize

IGNORED_REASONS = {"seed", "audit"}


def _slot_key(to: dict) -> str:
    return f"{to['shelfId']}:B{to['bay']}"


def fold_events(state: dict, events: list[dict]) -> dict:
    """Add placement events newer than `processedUntil` into department counts; returns a new state."""
    counts = copy.deepcopy((state or {}).get("counts") or {})
    seen = (state or {}).get("processedUntil") or ""
    newest = seen
    for e in sorted(events, key=lambda x: x.get("at") or ""):
        at = e.get("at") or ""
        if not at or at <= seen:
            continue
        newest = max(newest, at)
        dept, to = e.get("dept"), e.get("to")
        if e.get("reason") in IGNORED_REASONS or not dept or not to or "shelfId" not in to or "bay" not in to:
            continue
        bucket = counts.setdefault(str(dept).upper(), {})
        k = _slot_key(to)
        bucket[k] = bucket.get(k, 0) + 1
    return {"counts": counts, "processedUntil": newest}


def _in_range(call_clean: str, rng: dict) -> bool:
    k, lo, hi = call_key(call_clean), call_key(rng.get("from")), call_key(rng.get("to"))
    return k is not None and lo is not None and hi is not None and lo <= k <= hi


def range_suggestions(events: list[dict], rules: dict, now: str, min_count: int = 3, days: int = 30) -> list[dict]:
    """Suggest moving a call-number range to the bay the librarians keep choosing instead."""
    cutoff = (datetime.fromisoformat(now.replace("Z", "+00:00")) - timedelta(days=days)).astimezone(timezone.utc)
    ranges = (rules or {}).get("callRanges") or []
    groups: dict[tuple, int] = {}
    for e in events:
        if e.get("accepted") is not False or e.get("reason") in IGNORED_REASONS or not e.get("callNo") or not e.get("to"):
            continue
        try:
            at = datetime.fromisoformat(str(e["at"]).replace("Z", "+00:00"))
        except (KeyError, ValueError):
            continue
        if at < cutoff:
            continue
        clean, _ = normalize(e["callNo"])
        idx = next((i for i, r in enumerate(ranges) if clean and _in_range(clean, r)), None)
        if idx is None:
            continue
        to = e["to"]
        if to["shelfId"] == ranges[idx]["shelfId"] and to["bay"] == ranges[idx]["bay"]:
            continue
        key = (idx, to["shelfId"], to["bay"])
        groups[key] = groups.get(key, 0) + 1
    out = []
    for (idx, shelf, bay), n in sorted(groups.items(), key=lambda kv: (kv[0][0], -kv[1], kv[0][1], kv[0][2])):
        if n < min_count:
            continue
        r = ranges[idx]
        sid = hashlib.sha1(f"{idx}|{r['shelfId']}|{r['bay']}|{r['from']}|{r['to']}|{shelf}|{bay}".encode()).hexdigest()[:12]
        out.append({
            "id": f"RS-{sid}", "rangeIndex": idx,
            "from": {"shelfId": r["shelfId"], "bay": r["bay"], "fromCall": r["from"], "toCall": r["to"]},
            "to": {"shelfId": shelf, "bay": bay}, "count": n, "status": "open",
            "text": f"Update range {r['from']}-{r['to']} to Bay {bay}?",
        })
    return out
