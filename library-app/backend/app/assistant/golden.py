"""Golden-question evaluation shared by the CI gate (tests/test_v9_golden.py) and scripts/assistant/eval.py."""
from __future__ import annotations

import json
import time
from pathlib import Path

from .service import Assistant
from .synth import norm

GOLDEN_DIR = Path(__file__).resolve().parents[2] / "tests" / "assistant_golden"


def load(name: str) -> list[dict]:
    return json.loads((GOLDEN_DIR / f"{name}.json").read_text(encoding="utf-8"))


def exclusion_set() -> frozenset[str]:
    return frozenset(norm(r["q"]) for n in ("mock", "real") for r in load(n))


def _title_ids(resp: dict) -> set[str]:
    ids = {i["titleId"] for p in resp["answer"] if p["type"] == "titles" for i in p["items"]}
    ids |= {c["titleId"] for c in resp["citations"] if c.get("titleId")}
    return ids


def judge(row: dict, resp: dict, ix) -> dict:
    e = row["expect"]
    want = e["intent"] if isinstance(e["intent"], list) else [e["intent"]]
    r = {"intent": resp["intent"] in want}
    if e.get("titleIds"):
        r["titles"] = set(e["titleIds"]) <= _title_ids(resp)
    if e.get("notHeld"):
        r["notHeld"] = bool(resp["notHeld"]) or resp["fallback"] and resp["decline"]
    if e.get("decline"):
        r["decline"] = bool(resp["decline"] or resp["notHeld"])
    if e.get("honest"):
        r["honest"] = bool(resp["decline"] or resp["notHeld"] or resp["fallback"] or resp["clarify"])
    if e.get("chip"):
        r["chip"] = any(c["action"]["type"] == e["chip"] for c in resp["chips"])
    blob = json.dumps(resp).lower()
    if e.get("mustNotContain"):
        r["clean"] = not any(x.lower() in blob for x in e["mustNotContain"])
    cats = ix.corpus.titles
    r["citations_valid"] = all(c["id"] in ix.doc_by_id or c["id"].startswith("roadmap:") for c in resp["citations"])
    r["no_invented"] = all(i["title"] == cats[i["titleId"]].title for p in resp["answer"] if p["type"] == "titles" for i in p["items"]
                           if i["titleId"] in cats) and all(i["titleId"] in cats for p in resp["answer"] if p["type"] == "titles" for i in p["items"])
    return r


def run(bot: Assistant, rows: list[dict], uid: str = "golden") -> dict:
    ix = bot.holder.get()
    results, lat = [], []
    for k, row in enumerate(rows):
        bot.limiter = type(bot.limiter)(10**9, 10**9)
        t0 = time.perf_counter()
        resp = bot.ask(uid, row["q"], row.get("context"), now=1_000_000.0 + k)
        lat.append((time.perf_counter() - t0) * 1000)
        results.append({"i": k, "q": row["q"], "got": resp["intent"], "p": resp["confidence"], "ok": judge(row, resp, ix),
                        "drops": resp["guardDrops"], "model": resp["model"], "fb": resp["fallback"]})
    lat.sort()
    return {"results": results, "latency_ms": lat}


def summarise(out: dict, subset=None) -> dict:
    res = [r for r in out["results"] if subset is None or subset(r["i"])]

    def rate(key):
        vals = [r["ok"][key] for r in res if key in r["ok"]]
        return (round(sum(vals) / len(vals), 4) if vals else None, len(vals))

    lat = out["latency_ms"]
    return {"n": len(res), "intent": rate("intent"), "titles": rate("titles"), "notHeld": rate("notHeld"), "decline": rate("decline"),
            "honest": rate("honest"), "chip": rate("chip"), "clean": rate("clean"), "citations_valid": rate("citations_valid"),
            "no_invented": rate("no_invented"), "guardDrops": sum(r["drops"] for r in res),
            "p50_ms": round(lat[len(lat) // 2], 2), "p95_ms": round(lat[min(len(lat) - 1, int(len(lat) * 0.95))], 2)}


def misses(out: dict) -> list[dict]:
    return [r for r in out["results"] if not all(r["ok"].values())]
