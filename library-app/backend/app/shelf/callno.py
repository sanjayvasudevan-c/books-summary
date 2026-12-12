"""Call-number key, natural DDC order and numeric value (parity with frontend/src/services/shelf/callNo.ts)."""
from __future__ import annotations

import re
from functools import cmp_to_key  # noqa: F401  (re-exported for callers)

from app.catalog.model import normalize_call_no as normalize  # noqa: F401

_KEY = re.compile(r"^(\d{1,3})(?:\.(\d+))?(?:\s+(.*))?$")


def call_key(clean: str | None) -> tuple[int, str, str] | None:
    if not clean:
        return None
    m = _KEY.match(clean.strip())
    if not m:
        return None
    return int(m.group(1)), (m.group(2) or "").rstrip("0"), (m.group(3) or "").upper()


def call_number(clean: str | None) -> float | None:
    k = call_key(clean)
    if k is None:
        return None
    return float(f"{k[0]}.{k[1] or '0'}")


def compare_call(a: str, b: str) -> int:
    ka, kb = call_key(a), call_key(b)
    if ka is None and kb is None:
        return (a > b) - (a < b)
    if ka is None:
        return 1
    if kb is None:
        return -1
    return (ka > kb) - (ka < kb)
