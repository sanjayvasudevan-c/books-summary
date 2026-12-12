#!/usr/bin/env python3
"""Import the CIT accession register into Firestore (titles, copies, availability, meta/accession).

    # preview, touches nothing (add --target emulator to also diff against the emulator):
    python backend/scripts/import_catalog.py --dry-run
    # emulator (needs FIRESTORE_EMULATOR_HOST):
    python backend/scripts/import_catalog.py
    # a real project: two explicit flags, never implied, never a demo- project:
    python backend/scripts/import_catalog.py --target project --project P --confirm-project P

Idempotent and deterministic. Re-importing never resets lending state: existing copies only receive catalog
fields (not status, unavailableUntil, loc, shelfId, row, ratings). Demo copies are removed only by --purge-demo.
"""
from __future__ import annotations

import argparse
import json
import os
import pathlib
import re
import sys
from dataclasses import dataclass, field

HERE = pathlib.Path(__file__).resolve()
sys.path.insert(0, str(HERE.parents[1]))

from app.catalog.importer import CatalogDocs, build_documents, compute_availability, read_workbook  # noqa: E402,F401

REPO = HERE.parents[3]
DEFAULT_XLSX = REPO / "data" / "CIT_Library_Organized.xlsx"
DEFAULT_BOOKS_JSON = REPO / "data" / "books.json"
DEMO_ID = re.compile(r"^LIB1:[A-Z]+\d+-\d+$")
BATCH = 400
COPY_CATALOG_FIELDS = ("accNo", "titleId", "title", "author", "category", "department", "resourceType",
                       "callNo", "availDept", "dataFlags")


@dataclass
class WritePlan:
    ops: list = field(default_factory=list)  # (collection, id, data, merge)
    stats: dict = field(default_factory=dict)


def parse_args(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--xlsx", default=str(DEFAULT_XLSX))
    p.add_argument("--books-json", default=str(DEFAULT_BOOKS_JSON), help="books-summary json; '' to skip")
    p.add_argument("--dry-run", action="store_true")
    p.add_argument("--target", choices=["emulator", "project"], default=None)
    p.add_argument("--project")
    p.add_argument("--confirm-project")
    p.add_argument("--purge-demo", action="store_true", help="delete demo copies (LIB1:CS01-1 style)")
    return p.parse_args(argv)


def guard_target(args, env) -> None:
    target = args.target or "emulator"
    if target == "emulator":
        if not env.get("FIRESTORE_EMULATOR_HOST"):
            sys.exit("refusing to run: target is the emulator but FIRESTORE_EMULATOR_HOST is not set")
        return
    if not args.project or args.confirm_project != args.project:
        sys.exit("refusing to run: --target project needs --project P and a matching --confirm-project P")
    if args.project.startswith("demo-"):
        sys.exit("refusing to run: demo- projects are emulator-only")
    if env.get("FIRESTORE_EMULATOR_HOST"):
        sys.exit("refusing to run: FIRESTORE_EMULATOR_HOST is set, unset it to write to a real project")


def _changed(existing: dict | None, wanted: dict) -> bool:
    return existing is None or any(existing.get(k) != v for k, v in wanted.items())


def load_existing(db, docs: CatalogDocs) -> dict:
    return {
        "titles": db.get_many("titles", list(docs.titles)),
        "books": db.get_many("books", list(docs.copies)),
        "availability": db.get_many("availability", list(docs.availability)),
        "meta": db.get_many("meta", ["accession"]),
    }


def plan_writes(docs: CatalogDocs, existing: dict | None) -> WritePlan:
    ex = existing or {"titles": {}, "books": {}, "availability": {}, "meta": {}}
    plan = WritePlan()
    st = {"creates": 0, "updates": 0, "unchanged": 0}

    def add(col, doc_id, data, merge, old, wanted):
        if _changed(old, wanted):
            plan.ops.append((col, doc_id, data, merge))
            st["creates" if old is None else "updates"] += 1
        else:
            st["unchanged"] += 1

    for tid, t in docs.titles.items():
        add("titles", tid, t, True, ex["titles"].get(tid), t)
    merged_copies = []
    for cid, c in docs.copies.items():
        old = ex["books"].get(cid)
        if old is None:
            add("books", cid, c, False, None, c)
            merged_copies.append(c)
        else:
            wanted = {k: c[k] for k in COPY_CATALOG_FIELDS}
            add("books", cid, wanted, True, old, wanted)
            merged_copies.append({**c, "status": old.get("status", "on_shelf")})
    avail = compute_availability(docs.titles, merged_copies)
    for slug, a in avail.items():
        old = ex["availability"].get(slug)
        old_back = (old or {}).get("backOn", {})
        a["backOn"] = {t: v for t, v in old_back.items() if a["counts"].get(t, 0) == 0 and t in docs.titles}
        add("availability", slug, a, False, old, a)
    nxt = max(docs.max_acc_no + 1, (ex["meta"].get("accession") or {}).get("next", 0))
    add("meta", "accession", {"next": nxt}, False, ex["meta"].get("accession"), {"next": nxt})
    plan.stats = st | {"ops": len(plan.ops)}
    return plan


def apply_plan(db, plan: WritePlan, batch_size: int = BATCH) -> dict:
    for i in range(0, len(plan.ops), batch_size):
        db.commit(plan.ops[i:i + batch_size])
    return {"written": len(plan.ops)}


def purge_demo(db) -> dict:
    removed = {}
    for col in ("books", "bookCustody"):
        ids = [i for i in db.list_ids(col) if DEMO_ID.match(i)]
        for i in range(0, len(ids), BATCH):
            db.delete(col, ids[i:i + BATCH])
        removed[col] = sorted(ids)
    return removed


class FirestorePort:
    def __init__(self, project: str, emulator: bool):
        from google.cloud import firestore

        if emulator:
            from google.auth.credentials import AnonymousCredentials

            self.client = firestore.Client(project=project, credentials=AnonymousCredentials())
        else:
            self.client = firestore.Client(project=project)

    def get_many(self, col, ids):
        out = {}
        for i in range(0, len(ids), 300):
            refs = [self.client.collection(col).document(x) for x in ids[i:i + 300]]
            for snap in self.client.get_all(refs):
                if snap.exists:
                    out[snap.id] = snap.to_dict()
        return out

    def commit(self, ops):
        batch = self.client.batch()
        for col, doc_id, data, merge in ops:
            batch.set(self.client.collection(col).document(doc_id), data, merge=merge)
        batch.commit()

    def list_ids(self, col):
        return [d.id for d in self.client.collection(col).select([]).stream()]

    def delete(self, col, ids):
        batch = self.client.batch()
        for i in ids:
            batch.delete(self.client.collection(col).document(i))
        batch.commit()


def main(argv=None) -> int:
    args = parse_args(argv)
    summary_ids: set[str] = set()
    if args.books_json and pathlib.Path(args.books_json).exists():
        summary_ids = {b["title_id"] for b in json.loads(pathlib.Path(args.books_json).read_text())}
    docs = build_documents(read_workbook(args.xlsx), summary_ids)

    if args.dry_run and args.target is None:
        plan = plan_writes(docs, None)
        out = {"dryRun": True, "readExisting": False, "summary": docs.summary(), "plan": plan.stats}
        print(json.dumps(out, sort_keys=True, indent=2))
        return 0

    guard_target(args, os.environ)
    emulator = (args.target or "emulator") == "emulator"
    project = os.environ.get("GCLOUD_PROJECT", "demo-library") if emulator else args.project
    db = FirestorePort(project, emulator)
    plan = plan_writes(docs, load_existing(db, docs))
    out = {"dryRun": args.dry_run, "readExisting": True, "target": args.target or "emulator",
           "summary": docs.summary(), "plan": plan.stats}
    if not args.dry_run:
        out["applied"] = apply_plan(db, plan)
        if args.purge_demo:
            out["purged"] = {k: len(v) for k, v in purge_demo(db).items()}
    print(json.dumps(out, sort_keys=True, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
