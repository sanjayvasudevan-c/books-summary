#!/usr/bin/env python3
"""Upload the four ambient loops and register them in config/ambient. EMULATOR ONLY (there is no project target).

    FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_STORAGE_EMULATOR_HOST=127.0.0.1:9199 GCLOUD_PROJECT=demo-library \\
    PACKS_BUCKET=demo-library.appspot.com python backend/scripts/seed_ambient.py [--dry-run]

Run it once after `npm run seed:samples`. --dry-run checks the files against the Storage rules limits and writes nothing.
"""
from __future__ import annotations

import argparse
import json
import os
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))

from app.reels.ambient_seed import AmbientSeedError, plan, upload_ambient  # noqa: E402


def main(argv=None) -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--dry-run", action="store_true")
    args = p.parse_args(argv)
    try:
        tracks = plan()
        if args.dry_run:
            print(json.dumps({"dryRun": True, "ok": True, "tracks": [{k: t[k] for k in ("id", "path", "bytes")} for t in tracks]}, indent=2))
            return 0
        host = os.environ.get("FIREBASE_STORAGE_EMULATOR_HOST")
        if not os.environ.get("FIRESTORE_EMULATOR_HOST") or not host:
            print("refusing to run: FIRESTORE_EMULATOR_HOST and FIREBASE_STORAGE_EMULATOR_HOST must be set (emulator only)", file=sys.stderr)
            return 1
        from google.auth.credentials import AnonymousCredentials
        from google.cloud import storage as gcs

        from app.cms.firestore_store import FirestoreStore

        project = os.environ.get("GCLOUD_PROJECT", "demo-library")
        bucket_name = os.environ.get("PACKS_BUCKET", f"{project}.appspot.com")
        os.environ.setdefault("STORAGE_EMULATOR_HOST", f"http://{host}")
        bucket = gcs.Client(project=project, credentials=AnonymousCredentials()).bucket(bucket_name)
        print(json.dumps(upload_ambient(bucket, bucket_name, FirestoreStore(project, True), emulator_host=host), indent=2))
        return 0
    except AmbientSeedError as exc:
        print(f"ambient seed error: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
