"""ask(): rate limit, understand, decide, compose, guard, count. Nothing about the question is stored or logged."""
from __future__ import annotations

import logging
import time
import unicodedata
from collections import defaultdict, deque
from dataclasses import dataclass, field

from . import guard
from .model import Context
from .policy import Thresholds, compose

log = logging.getLogger("assistant")
MAX_Q = 300
PER_MIN, PER_DAY = 10, 100
_CTRL = {c for c in range(32) if c not in (9, 10)} | {127}


class BadQuery(ValueError):
    pass


class RateLimited(Exception):
    def __init__(self, retry_after: int) -> None:
        self.retry_after = retry_after


def clean_query(q) -> str:
    if not isinstance(q, str):
        raise BadQuery("bad_query")
    s = unicodedata.normalize("NFKC", q)
    s = "".join(ch for ch in s if ord(ch) not in _CTRL and unicodedata.category(ch) not in ("Cf",))
    s = " ".join(s.split())
    if not 1 <= len(s) <= MAX_Q:
        raise BadQuery("bad_query")
    return s


class RateLimiter:
    def __init__(self, per_min: int = PER_MIN, per_day: int = PER_DAY) -> None:
        self.per_min, self.per_day = per_min, per_day
        self.min: dict[str, deque] = defaultdict(deque)
        self.day: dict[str, list] = defaultdict(lambda: [None, 0])

    def hit(self, uid: str, now: float) -> None:
        dq = self.min[uid]
        while dq and now - dq[0] >= 60:
            dq.popleft()
        if len(dq) >= self.per_min:
            raise RateLimited(max(1, int(60 - (now - dq[0]))))
        d = self.day[uid]
        key = int(now // 86400)
        if d[0] != key:
            d[0], d[1] = key, 0
        if d[1] >= self.per_day:
            raise RateLimited(int(86400 - now % 86400))
        dq.append(now)
        d[1] += 1


@dataclass
class Counters:
    asks: int = 0
    fallbacks: int = 0
    declines: int = 0
    notHeld: int = 0
    clarify: int = 0
    guardDrops: int = 0
    byIntent: dict = field(default_factory=dict)
    ms: list = field(default_factory=list)

    def snapshot(self) -> dict:
        ms = sorted(self.ms)
        pick = lambda p: ms[min(len(ms) - 1, int(p * len(ms)))] if ms else 0  # noqa: E731
        return {"asks": self.asks, "byIntent": dict(self.byIntent), "fallbacks": self.fallbacks, "declines": self.declines,
                "notHeld": self.notHeld, "clarify": self.clarify, "guardDrops": self.guardDrops,
                "p50ms": round(pick(0.5), 2), "p95ms": round(pick(0.95), 2)}


class Assistant:
    def __init__(self, holder, limiter: RateLimiter | None = None, thresholds: Thresholds | None = None) -> None:
        self.holder, self.limiter = holder, limiter or RateLimiter()
        self.th = thresholds or Thresholds()
        self.counters = Counters()

    def ask(self, uid: str, q, context: dict | None, now: float | None = None) -> dict:
        now = time.time() if now is None else now
        text = clean_query(q)
        self.limiter.hit(uid, now)
        t0 = time.perf_counter()
        ix = self.holder.get()
        ctx = self._ctx(context or {}, ix)
        u = ix.model.understand(text, ctx, ix.lexicon)
        b = compose(ix, u, ctx, self.th)
        parts, drops = guard.check(b.parts, b.seen, ix.corpus, ix.doc_by_id)
        c = self.counters
        c.asks += 1
        c.byIntent[u.intent] = c.byIntent.get(u.intent, 0) + 1
        c.fallbacks += b.fallback
        c.declines += b.decline
        c.notHeld += b.not_held
        c.clarify += b.clarify
        c.guardDrops += drops
        if not parts:
            parts = [{"type": "text", "template": "decline", "text": "I can only answer from the library's books, roadmaps, clubs and Tech Weekly.", "cites": []}]
        cited = {i for p in parts for i in p.get("cites", [])}
        title_ids = [i["titleId"] for p in parts if p["type"] == "titles" for i in p["items"]]
        new_ctx = {"titleId": title_ids[0] if len(title_ids) == 1 else ctx.title_id, "topic": u.slots.topic or ctx.topic,
                   "roadmapId": u.slots.roadmap or ctx.roadmap_id, "intent": u.intent}
        dt = (time.perf_counter() - t0) * 1000
        c.ms.append(dt)
        if len(c.ms) > 2000:
            del c.ms[:1000]
        bucket = "high" if u.p >= 0.8 else "mid" if u.p >= 0.6 else "low"
        log.info("assistant ask intent=%s conf=%s fallback=%s ms=%d", u.intent, bucket, b.fallback, dt)
        return {"model": ix.model.name, "index": ", ".join(f"{n} v{v}" for n, v in ix.signature), "intent": u.intent,
                "confidence": round(u.p, 3), "fallback": b.fallback, "clarify": b.clarify, "answer": parts,
                "citations": [v for k, v in b.cited.items() if k in cited], "chips": b.chips, "context": new_ctx,
                "notHeld": b.not_held_terms, "decline": b.decline, "guardDrops": drops}

    @staticmethod
    def _ctx(raw: dict, ix) -> Context:
        tid = raw.get("titleId")
        topic = raw.get("topic")
        rid = raw.get("roadmapId")
        return Context(tid if isinstance(tid, str) and tid in ix.corpus.titles else None,
                       topic if isinstance(topic, str) and topic in ix.corpus.topics else None,
                       rid if isinstance(rid, str) and any((r.get("slug") or r.get("id")) == rid for r in ix.corpus.roadmaps) else None,
                       raw.get("intent") if isinstance(raw.get("intent"), str) else None)
