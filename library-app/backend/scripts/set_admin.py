#!/usr/bin/env python3
"""Owner one-off: grant (or revoke) the `role: admin` custom claim for an existing account.

    python backend/scripts/set_admin.py --email librarian@college.edu --dry-run
    python backend/scripts/set_admin.py --email librarian@college.edu

Needs Application Default Credentials for the Firebase project (for example
GOOGLE_APPLICATION_CREDENTIALS pointing at a service-account key kept OUTSIDE the repo) and
COLLEGE_DOMAIN set. It only touches the custom claim: Firestore profiles are not read or rewritten.
The user must sign in again (or wait for the token refresh) to pick the claim up.
"""
import argparse
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))

from app import roles  # noqa: E402


def run(argv, auth_mod=None, domain=None) -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    who = p.add_mutually_exclusive_group(required=True)
    who.add_argument("--email")
    who.add_argument("--uid")
    p.add_argument("--role", choices=["admin", "student"], default="admin")
    p.add_argument("--dry-run", action="store_true")
    args = p.parse_args(argv)

    if domain is None:
        domain = os.environ.get("COLLEGE_DOMAIN", "")
    if auth_mod is None:
        from firebase_admin import auth as auth_mod  # noqa: F811

        from app.firebase import init_firebase

        init_firebase()

    try:
        r = roles.grant_role(
            auth_mod, role=args.role, domain=domain, uid=args.uid, email=args.email, dry_run=args.dry_run
        )
    except (roles.RoleError, LookupError) as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 2
    prefix = "DRY RUN: " if r["dry_run"] else ""
    verb = "would set" if r["dry_run"] else "set"
    if r["changed"]:
        print(f"{prefix}{verb} role={r['role']} for {r['email']} ({r['uid']}); profile docs untouched")
    else:
        print(f"{prefix}no change: {r['email']} already has role={r['role']}")
    return 0


if __name__ == "__main__":
    sys.exit(run(sys.argv[1:]))
