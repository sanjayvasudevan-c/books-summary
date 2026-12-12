#!/usr/bin/env python3
"""Build the versioned catalog pack and manifest.

    python backend/scripts/build_packs.py --out library-app/packs-out                    # folder only
    python backend/scripts/build_packs.py --out packs-out --upload emulator --bucket demo-library.appspot.com --write-manifest
    python backend/scripts/build_packs.py --upload project --project P --confirm-project P --bucket B --write-manifest

Same content gives the same version (no bump). Uploads follow the importer's guards: emulator by default,
a real project only with --project and a matching --confirm-project.
"""
from __future__ import annotations

import argparse
import json
import os
import pathlib
import sys
from datetime import datetime, timezone

HERE = pathlib.Path(__file__).resolve()
sys.path.insert(0, str(HERE.parents[1]))
sys.path.insert(0, str(HERE.parent))

import import_catalog as ic  # noqa: E402
from app.catalog.importer import build_documents, read_workbook  # noqa: E402
from app.packs import storage  # noqa: E402
from app.packs.builder import encode_pack, next_manifest  # noqa: E402
from app.packs.catalog import build_catalog_pack  # noqa: E402


def parse_args(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--source", choices=["xlsx", "firestore"], default="xlsx")
    p.add_argument("--xlsx", default=str(ic.DEFAULT_XLSX))
    p.add_argument("--books-json", default=str(ic.DEFAULT_BOOKS_JSON))
    p.add_argument("--out", default="packs-out")
    p.add_argument("--upload", choices=["emulator", "project"], default=None)
    p.add_argument("--project")
    p.add_argument("--confirm-project")
    p.add_argument("--bucket")
    p.add_argument("--write-manifest", action="store_true")
    return p.parse_args(argv)


def load_titles(args) -> list[dict]:
    if args.source == "firestore":
        guard = argparse.Namespace(target=args.upload or "emulator", project=args.project,
                                   confirm_project=args.confirm_project)
        ic.guard_target(guard, os.environ)
        port = ic.FirestorePort(args.project or os.environ.get("GCLOUD_PROJECT", "demo-library"),
                                guard.target == "emulator")
        return [d.to_dict() for d in port.client.collection("titles").stream()]
    ids: set[str] = set()
    if args.books_json and pathlib.Path(args.books_json).exists():
        ids = {b["title_id"] for b in json.loads(pathlib.Path(args.books_json).read_text())}
    return list(build_documents(read_workbook(args.xlsx), ids).titles.values())


def main(argv=None) -> int:
    args = parse_args(argv)
    out = pathlib.Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    blob = encode_pack(build_catalog_pack(load_titles(args)))

    manifest_path = out / "manifest.json"
    prev = json.loads(manifest_path.read_text()) if manifest_path.exists() else None
    port = None
    if args.upload:
        ic.guard_target(argparse.Namespace(target=args.upload, project=args.project,
                                           confirm_project=args.confirm_project), os.environ)
        port = ic.FirestorePort(args.project or os.environ.get("GCLOUD_PROJECT", "demo-library"),
                                args.upload == "emulator")
        if args.write_manifest:
            got = port.get_many("meta", ["manifest"]).get("manifest")
            prev = got or prev
    cur = ((prev or {}).get("packs") or {}).get("catalog")
    unchanged = bool(cur and cur["sha256"] == blob.sha256)
    v = cur["v"] if unchanged else (cur["v"] + 1 if cur else 1)
    url = cur["url"] if unchanged else f"catalog.v{v}.json.gz"

    if args.upload and not unchanged:
        from google.cloud import storage as gcs

        host = os.environ.get("FIREBASE_STORAGE_EMULATOR_HOST") if args.upload == "emulator" else None
        if args.upload == "emulator":
            from google.auth.credentials import AnonymousCredentials

            os.environ.setdefault("STORAGE_EMULATOR_HOST", f"http://{host or '127.0.0.1:9199'}")
            client = gcs.Client(project=args.project or "demo-library", credentials=AnonymousCredentials())
        else:
            client = gcs.Client(project=args.project)
        url = storage.upload_pack(client.bucket(args.bucket), args.bucket, "catalog", v, blob, host)
    manifest = next_manifest(prev, "catalog", blob, url, datetime.now(timezone.utc).isoformat(timespec="seconds"))

    if not unchanged:
        (out / f"catalog.v{v}.json.gz").write_bytes(blob.gz)
    manifest_path.write_text(json.dumps(manifest, indent=2, sort_keys=True))
    if port and args.write_manifest and not unchanged:
        port.commit([("meta", "manifest", manifest, False)])
    print(json.dumps({"version": v, "unchanged": unchanged, "rows": blob.rows, "rawBytes": blob.bytes,
                      "gzBytes": len(blob.gz), "sha256": blob.sha256}, sort_keys=True))
    return 0


if __name__ == "__main__":
    sys.exit(main())
