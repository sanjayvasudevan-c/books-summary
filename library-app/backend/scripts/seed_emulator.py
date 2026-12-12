#!/usr/bin/env python3
"""Seed the LOCAL Firebase emulators with the dev quick-login accounts and dev books.

    cd frontend && npx firebase emulators:start --only firestore,auth --project demo-library
    # other terminal:
    FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 \
      GCLOUD_PROJECT=demo-library python backend/scripts/seed_emulator.py

Refuses to run unless both emulator host variables are set, so it can never touch production.
Accounts come from frontend/src/services/devAccounts.ts (single source). Users are created email-verified;
only the admin account gets the `role: admin` claim. Profile docs always say role 'student' (the claim rules).
"""
import json
import os
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
DEV_ACCOUNTS = ROOT / "frontend" / "src" / "services" / "devAccounts.ts"
DEV_BOOKS = ROOT / "frontend" / "assets" / "data" / "books.json"
FIELD = re.compile(r"(\w+):\s*'([^']*)'")


def require_emulator() -> None:
    missing = [k for k in ("FIRESTORE_EMULATOR_HOST", "FIREBASE_AUTH_EMULATOR_HOST") if not os.environ.get(k)]
    if missing:
        sys.exit(f"refusing to run without {', '.join(missing)} (this script is for the emulators only)")


def parse_dev_accounts() -> list[dict]:
    text = DEV_ACCOUNTS.read_text()
    out = []
    for block in re.split(r"\n  \{\n", text)[1:]:
        fields = dict(FIELD.findall(block))
        if "email" in fields and "password" in fields:
            out.append(fields)
    return out


def seed(auth_mod, db, accounts: list[dict], books: list[dict]) -> None:
    """`db` needs one method: set(collection, doc_id, data)."""
    for a in accounts:
        try:
            user = auth_mod.get_user_by_email(a["email"])
        except auth_mod.UserNotFoundError:
            user = auth_mod.create_user(
                uid=a["uid"], email=a["email"], password=a["password"], email_verified=True,
                display_name=a.get("name"),
            )
        auth_mod.update_user(user.uid, email_verified=True)
        auth_mod.set_custom_user_claims(user.uid, {"role": "admin"} if a["role"] == "admin" else {})
        db.set(
            "users", user.uid,
            {k: a[k] for k in ("email", "name", "studentId", "department", "createdAt") if k in a}
            | {"uid": user.uid, "role": "student"},
        )
    for b in books:
        b = dict(b)
        owner, history = b.pop("currentOwner", None), b.pop("history", [])
        db.set("books", b["id"], b)
        db.set("bookCustody", b["id"], {"uid": None, "currentOwner": owner, "history": history})


class _FirestoreWriter:
    def __init__(self):
        from google.auth.credentials import AnonymousCredentials
        from google.cloud import firestore

        self.client = firestore.Client(
            project=os.environ.get("GCLOUD_PROJECT", "demo-library"), credentials=AnonymousCredentials()
        )

    def set(self, col, doc_id, data):
        self.client.collection(col).document(doc_id).set(data)


def main() -> None:
    require_emulator()
    import firebase_admin
    from firebase_admin import auth

    firebase_admin.initialize_app(options={"projectId": os.environ.get("GCLOUD_PROJECT", "demo-library")})
    seed(auth, _FirestoreWriter(), parse_dev_accounts(), json.loads(DEV_BOOKS.read_text()))
    print("seeded dev accounts and books into the emulators")


if __name__ == "__main__":
    main()
