"""Bulk import of CMS rows (JSON rows or CSV text) through the same validators and write path as the admin UI."""
from __future__ import annotations

import csv
import io
import json
import re
from dataclasses import dataclass, field
from typing import Callable

from app.cms.registry import TYPE_INFO, collection_for
from app.cms.service import CmsService
from app.cms.specs import SPECS
from app.cms.types import Issue

MAX_ROWS = 2000
LISTY = {"tags", "topicRefs", "titleRefs"}


class TooManyRows(Exception):
    code = "too_many_rows"


@dataclass
class ImportResult:
    created: list[str] = field(default_factory=list)
    updated: list[str] = field(default_factory=list)
    unchanged: list[str] = field(default_factory=list)
    skipped: list[dict] = field(default_factory=list)
    rejected: list[dict] = field(default_factory=list)
    published: list[str] = field(default_factory=list)
    publish_failed: list[dict] = field(default_factory=list)
    extra: dict = field(default_factory=dict)

    def to_json(self) -> dict:
        return {"created": self.created, "updated": self.updated, "unchanged": self.unchanged, "skipped": self.skipped,
                "rejected": self.rejected, "published": self.published, "publishFailed": self.publish_failed, **self.extra}


def parse_rows_csv(text: str) -> list[dict]:
    """CSV text to dict rows: BOM stripped, CRLF tolerant, blank lines skipped, headers and cells trimmed."""
    text = text.lstrip("﻿")
    reader = csv.DictReader(io.StringIO(text, newline=""))
    rows = []
    for r in reader:
        if r is None or all((v or "").strip() == "" for v in r.values() if not isinstance(v, list)):
            continue
        rows.append({(k or "").strip(): (v or "").strip() for k, v in r.items() if k is not None})
    return rows


def coerce_row(type_: str, row: dict) -> dict:
    """Typed value from CSV-style string cells using the type's field spec (lists use '|', objects use JSON)."""
    spec = SPECS[type_]
    kinds = {f["key"]: f for f in spec.fields}
    for vs in (spec.variants or {}).values():
        kinds.update({f["key"]: f for f in vs})
    out: dict = {}
    for k, v in row.items():
        if v is None or (isinstance(v, str) and v.strip() == ""):
            continue
        f = kinds.get(k)
        if f is None or not isinstance(v, str):
            out[k] = v
        elif f["kind"] in LISTY or (f["kind"] == "list" and len(f.get("of", [])) == 1 and f["of"][0]["key"] == ""):
            out[k] = [x.strip() for x in v.split("|") if x.strip()]
        elif f["kind"] == "list":
            try:
                out[k] = json.loads(v)
            except ValueError:
                out[k] = v  # left as a string: validation reports bad_type
        elif f["kind"] == "number":
            try:
                out[k] = float(v) if "." in v else int(v)
            except ValueError:
                out[k] = v
        elif f["kind"] == "bool":
            out[k] = v.strip().lower() in ("1", "true", "yes", "y")
        else:
            out[k] = v
    return out


def _slug(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")[:60]


def natural_key(type_: str, value: dict) -> str:
    nk = TYPE_INFO[type_].natural_key
    v = value.get(nk)
    if isinstance(v, str) and v.strip():
        return v.strip()
    if nk == "id":  # posts and reels: derive a stable id from content
        base = f"{value.get('clubId', '')}-{value.get('title', '')}" if type_ in ("article", "podcast", "event") else f"{value.get('type', '')}-{value.get('headline', '')}"
        return _slug(base)
    return ""


def _is_admin_edited(existing: dict) -> bool:
    if existing.get("importedFrom") in (None, "admin"):
        return True
    return bool(existing.get("updatedAt") and existing.get("importedAt") and existing["updatedAt"] > existing["importedAt"])


def import_items(service: CmsService, type_: str, rows: list, *, mode: str = "draft", actor: str,
                 max_rows: int = MAX_ROWS, imported_from: str = "import",
                 status_of: Callable[[dict], str] | None = None,
                 publish_filter: Callable[[dict], bool] | None = None) -> ImportResult:
    if len(rows) > max_rows:
        raise TooManyRows()
    res = ImportResult()
    store, col = service.store, collection_for(type_)
    ctx = service.validation_ctx(type_, publishing=False)
    from app.cms.validate import validate

    now = service.now()
    seen: set[str] = set()
    ops, touched = [], []
    for i, value in enumerate(rows):
        if not isinstance(value, dict):
            res.rejected.append({"row": i, "key": None, "issues": [["", "bad_type"]]})
            continue
        key = natural_key(type_, value)
        if not key or "/" in key:
            res.rejected.append({"row": i, "key": key or None, "issues": [[TYPE_INFO[type_].natural_key, "required" if not key else "bad_slug"]]})
            continue
        if key in seen:
            res.rejected.append({"row": i, "key": key, "issues": [[TYPE_INFO[type_].natural_key, "duplicate"]]})
            continue
        seen.add(key)
        issues: list[Issue] = validate(SPECS[type_], value, ctx)
        if issues:
            res.rejected.append({"row": i, "key": key, "issues": [list(x) for x in issues]})
            continue
        existing = store.get(col, key)
        if existing is not None and _is_admin_edited(existing):
            res.skipped.append({"key": key, "reason": "admin_edited"})
            continue
        same = existing is not None and all(existing.get(k) == v for k, v in value.items() if k != "id")
        if same:
            res.unchanged.append(key)
            touched.append(key)
            continue
        status = existing["status"] if existing else (status_of(value) if status_of else "draft")
        doc = {**(existing or {}), **{k: v for k, v in value.items() if k != "id"}, "status": status,
               "version": int((existing or {}).get("version", 0)), "importedFrom": imported_from, "importedAt": now,
               "updatedAt": now, "updatedBy": actor}
        if col == "posts":
            doc["kind"] = type_
        ops.append((col, key, doc, False))
        (res.updated if existing else res.created).append(key)
        touched.append(key)
    store.commit(ops)
    if mode == "publish" and touched:
        todo = []
        for k in touched:
            doc = store.get(col, k)
            if doc["status"] != "published" and (publish_filter is None or publish_filter(doc)):
                todo.append(k)
        outs, affected = service._publish_docs(type_, todo, actor, "content.publish")
        # V6 fix: an already-published doc that an import just changed must reach its pack too.
        from app.cms.registry import packs_for

        for k in res.updated:
            doc = store.get(col, k)
            if doc and doc["status"] == "published":
                affected.update(packs_for(type_, {**doc, "id": k}))
        for o in outs:
            (res.published if o.ok else res.publish_failed).append(o.id if o.ok else {"key": o.id, "issues": [list(x) for x in o.issues]})
        if affected:
            service._rebuild(affected, False)
    return res
