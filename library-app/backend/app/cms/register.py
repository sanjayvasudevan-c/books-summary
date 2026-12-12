"""Accession-register import (Titles and Copies sheets exported to CSV or JSON rows): diff first, then apply."""
from __future__ import annotations

from dataclasses import dataclass

from app.catalog.importer import RawCatalog, build_documents
from app.catalog.plan import COPY_CATALOG_FIELDS, WritePlan, _changed, apply_plan, load_existing, plan_writes
from app.cms.store import CmsStore

MAX_COPY_ROWS = 30000
MISSING_LIMIT = 0.05


class TooManyCopies(Exception):
    code = "too_many_rows"


class TooManyMissing(Exception):
    code = "too_many_missing"


@dataclass
class RegisterDiff:
    summary: dict
    samples: dict
    plan: WritePlan
    docs: object


def _coerce(rows: list[dict]) -> list[dict]:
    out = []
    for r in rows:
        r = dict(r)
        for k in ("Year", "Year of Publication", "Acc.No.", "Price"):
            v = r.get(k)
            if isinstance(v, str):
                v = v.strip()
                r[k] = int(v) if v.isdigit() else (None if k != "Acc.No." else v)
            elif v == "":
                r[k] = None
        out.append({k: (None if v == "" else v) for k, v in r.items()})
    return out


def register_diff(store: CmsStore, titles_rows: list[dict], copies_rows: list[dict]) -> RegisterDiff:
    if len(copies_rows) > MAX_COPY_ROWS:
        raise TooManyCopies()
    have_content = {d["id"] for d in store.list("titleContent", where=[("status", "==", "published")])}
    docs = build_documents(RawCatalog(titles=_coerce(titles_rows), copies=_coerce(copies_rows)), have_content)
    existing = load_existing(store, docs)
    plan = plan_writes(docs, existing)
    tn = [t for t in docs.titles if t not in existing["titles"]]
    tc = [t for t, d in docs.titles.items() if t in existing["titles"] and _changed(existing["titles"][t], d)]
    cn = [c for c in docs.copies if c not in existing["books"]]
    cc = [c for c, d in docs.copies.items() if c in existing["books"]
          and _changed(existing["books"][c], {k: d[k] for k in COPY_CATALOG_FIELDS})]
    in_store = {i for i in store.list_ids("books") if i.startswith("LIB1:ACC-")}
    missing = sorted(in_store - set(docs.copies))
    summary = {"titles_new": len(tn), "titles_changed": len(tc), "copies_new": len(cn), "copies_changed": len(cc),
               "copies_missing": len(missing), "copies_in_file": len(docs.copies), "writes": len(plan.ops)}
    summary["unchanged"] = len(docs.copies) - len(cn) - len(cc)
    samples = {"titles_new": tn[:20], "titles_changed": tc[:20], "copies_new": cn[:20], "copies_changed": cc[:20], "copies_missing": missing[:20]}
    return RegisterDiff(summary, samples, plan, docs)


def register_apply(store: CmsStore, titles_rows: list[dict], copies_rows: list[dict], *, allow_missing: bool = False) -> dict:
    diff = register_diff(store, titles_rows, copies_rows)
    total = max(1, diff.summary["copies_in_file"] + diff.summary["copies_missing"])
    if not allow_missing and diff.summary["copies_missing"] / total > MISSING_LIMIT:
        raise TooManyMissing()
    written = apply_plan(store, diff.plan)
    return {**diff.summary, "written": written["written"]}
