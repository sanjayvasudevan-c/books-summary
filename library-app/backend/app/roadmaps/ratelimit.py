"""Per-user fixed-window rate limits in `rateLimits/{uid}` (server-only collection, one doc per user)."""
from __future__ import annotations


class RateLimited(Exception):
    code = "rate_limited"

    def __init__(self, bucket: str, retry_after: int) -> None:
        super().__init__(bucket)
        self.bucket, self.retry_after = bucket, retry_after


def hit(store, uid: str, bucket: str, limit: int, window_s: int, now_s: float) -> None:
    """Counts one use of `bucket`; raises RateLimited when `limit` uses already happened in the current window."""

    def tx(t):
        doc = t.get("rateLimits", uid) or {}
        b = dict((doc.get("buckets") or {}).get(bucket) or {})
        if not b or now_s - b.get("start", 0) >= window_s:
            b = {"start": now_s, "n": 0}
        if b["n"] >= limit:
            raise RateLimited(bucket, max(1, int(b["start"] + window_s - now_s)))
        b["n"] += 1
        t.set("rateLimits", uid, {"buckets": {**(doc.get("buckets") or {}), bucket: b}})

    store.transaction(tx)
