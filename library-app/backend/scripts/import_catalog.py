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
from app.catalog.plan import (  # noqa: E402,F401  (re-exported: tests and other scripts import these from here)
    BATCH, COPY_CATALOG_FIELDS, DEMO_ID, FirestorePort, WritePlan, _changed, apply_plan, load_existing, plan_writes, purge_demo)

REPO = HERE.parents[3]
DEFAULT_XLSX = REPO / "data" / "CIT_Library_Organized.xlsx"
DEFAULT_BOOKS_JSON = REPO / "data" / "books.json"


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
