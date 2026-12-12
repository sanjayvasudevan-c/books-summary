"""Authoritative CMS validation: the Python twin of frontend/src/cms/validate.ts."""
from __future__ import annotations

import math
import re
from datetime import datetime, timezone

from .types import ContentSpec, Ctx, Issue

SLUG = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")
HTTPS = re.compile(r"https://[^\s/?#]+(?:[/?#]\S*)?", re.IGNORECASE)
HHMM = re.compile(r"([01][0-9]|2[0-3]):[0-5][0-9]")
ISOWEEK = re.compile(r"[0-9]{4}-W(0[1-9]|[1-4][0-9]|5[0-3])")
ISO = re.compile(r"([0-9]{4})-([0-9]{2})-([0-9]{2})(?:T([0-9]{2}):([0-9]{2})(?::([0-9]{2})(?:\.[0-9]+)?)?(Z|[+-][0-9]{2}:[0-9]{2})?)?")
LISTY = {"list", "tags", "topicRefs", "titleRefs"}


def is_https(s: str) -> bool:
    return HTTPS.fullmatch(s) is not None


def is_slug(s: str) -> bool:
    return SLUG.fullmatch(s) is not None


def parse_iso(s: str) -> int | None:
    """Epoch milliseconds of an ISO-8601 date or date-time (no zone means UTC), or None."""
    m = ISO.fullmatch(s)
    if not m:
        return None
    y, mo, d = int(m[1]), int(m[2]), int(m[3])
    hh = int(m[4]) if m[4] is not None else 0
    mi = int(m[5]) if m[5] is not None else 0
    ss = int(m[6]) if m[6] is not None else 0
    if mo < 1 or mo > 12 or d < 1 or hh > 23 or mi > 59 or ss > 59:
        return None
    leap = (y % 4 == 0 and y % 100 != 0) or y % 400 == 0
    dim = [31, 29 if leap else 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1]
    if d > dim:
        return None
    offset = 0
    z = m[7]
    if z and z != "Z":
        oh, om = int(z[1:3]), int(z[4:6])
        if oh > 23 or om > 59:
            return None
        offset = (-1 if z[0] == "-" else 1) * (oh * 60 + om)
    dt = datetime(y, mo, d, hh, mi, ss, tzinfo=timezone.utc)
    return int(dt.timestamp()) * 1000 - offset * 60000


def _check_ref(f: dict, v: str, path: str, ctx: Ctx, out: list[Issue]) -> None:
    rk = f.get("refKind")
    s = {"club": ctx.club_ids, "title": ctx.title_ids, "topic": ctx.topic_slugs, "post": ctx.post_ids}.get(rk)
    if s is not None and v not in s:
        out.append((path, "bad_ref"))


def _push_str(f: dict, v, path: str, ctx: Ctx, out: list[Issue]) -> None:
    if not isinstance(v, str):
        out.append((path, "bad_type"))
        return
    if f.get("max") is not None and len(v) > f["max"]:
        out.append((path, "too_long"))
    p = f.get("pattern")
    if p == "slug" and not is_slug(v):
        out.append((path, "bad_slug"))
    if p == "https" and not is_https(v):
        out.append((path, "bad_url"))
    if p == "hhmm" and not HHMM.fullmatch(v):
        out.append((path, "bad_date"))
    if p == "isoweek" and not ISOWEEK.fullmatch(v):
        out.append((path, "bad_date"))
    if p == "iso" and parse_iso(v) is None:
        out.append((path, "bad_date"))
    if f.get("refKind"):
        _check_ref(f, v, path, ctx, out)


def _field(f: dict, v, path: str, ctx: Ctx, out: list[Issue]) -> None:
    kind = f["kind"]
    if kind in LISTY:
        if v is not None and not isinstance(v, list):
            out.append((path, "bad_type"))
            return
        arr = v if isinstance(v, list) else []
        mn = f.get("minItems", 0)
        if mn > 0 and len(arr) < mn:
            out.append((path, "too_few"))
        elif f.get("required") and len(arr) == 0:
            out.append((path, "required"))
        if f.get("maxItems") is not None and len(arr) > f["maxItems"]:
            out.append((path, "too_many"))
        if kind == "list":
            of = f.get("of", [])
            for i, item in enumerate(arr):
                p = f"{path}.{i}"
                if len(of) == 1 and of[0]["key"] == "":
                    sub = {**of[0], "required": of[0].get("required", True)}
                    _field(sub, item, p, ctx, out)
                    continue
                if not isinstance(item, dict):
                    out.append((p, "bad_type"))
                    continue
                for sub in of:
                    sif = sub.get("showIf")
                    if sif and item.get(sif["key"]) != sif["equals"]:
                        continue
                    _field(sub, item.get(sub["key"]), f"{p}.{sub['key']}", ctx, out)
            return
        seen: set[str] = set()
        for i, item in enumerate(arr):
            p = f"{path}.{i}"
            if not isinstance(item, str):
                out.append((p, "bad_type"))
                continue
            if kind == "tags":
                if len(item) > f.get("max", 40):
                    out.append((p, "too_long"))
            elif kind == "topicRefs":
                if not is_slug(item):
                    out.append((p, "bad_slug"))
                elif ctx.topic_slugs is not None and item not in ctx.topic_slugs:
                    out.append((p, "bad_ref"))
            elif ctx.title_ids is not None and item not in ctx.title_ids:
                out.append((p, "bad_ref"))
            if item in seen:
                out.append((p, "duplicate"))
            seen.add(item)
        return

    if v is None or v == "":
        if f.get("required"):
            out.append((path, "required"))
        return
    if kind in ("text", "longtext", "markdown"):
        _push_str(f, v, path, ctx, out)
    elif kind in ("url", "image", "audio"):
        _push_str({**f, "pattern": "https"}, v, path, ctx, out)
    elif kind == "date":
        _push_str({**f, "pattern": "iso"}, v, path, ctx, out)
    elif kind == "select":
        if not isinstance(v, str) or v not in f.get("options", []):
            out.append((path, "bad_option"))
    elif kind == "number":
        if isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v):
            out.append((path, "bad_number"))
        elif (f.get("min") is not None and v < f["min"]) or (f.get("max") is not None and v > f["max"]):
            out.append((path, "out_of_range"))
    elif kind == "bool":
        if not isinstance(v, bool):
            out.append((path, "bad_type"))


def sort_issues(issues: list[Issue]) -> list[Issue]:
    return sorted(set(issues))


def validate(spec: ContentSpec, value, ctx: Ctx | None = None) -> list[Issue]:
    ctx = ctx or Ctx()
    if not isinstance(value, dict):
        return [("", "bad_type")]
    out: list[Issue] = []
    fields = list(spec.fields)
    if spec.variant_key and spec.variants:
        v = value.get(spec.variant_key)
        if isinstance(v, str) and v in spec.variants:
            fields += spec.variants[v]
    for f in fields:
        sif = f.get("showIf")
        if sif and value.get(sif["key"]) != sif["equals"]:
            continue
        _field(f, value.get(f["key"]), f["key"], ctx, out)
    if spec.extra:
        out += spec.extra(value, ctx)
    return sort_issues(out)


_SHAPE_KEYS = ("key", "kind", "required", "max", "min", "options", "minItems", "maxItems", "pattern", "refKind", "showIf")


def _shape(f: dict) -> dict:
    o = {k: f[k] for k in _SHAPE_KEYS if f.get(k) is not None and not (k == "required" and f[k] is False)}
    if f.get("of"):
        o["of"] = [_shape(x) for x in f["of"]]
    return o


def describe_spec(spec: ContentSpec) -> dict:
    o: dict = {"collection": spec.collection, "naturalKey": spec.natural_key, "fields": [_shape(f) for f in spec.fields]}
    if spec.variant_key:
        o["variantKey"] = spec.variant_key
    if spec.variants:
        o["variants"] = {k: [_shape(f) for f in fs] for k, fs in spec.variants.items()}
    return o
