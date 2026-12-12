"""Role management via the `role` Firebase custom claim.

The claim is the only authority for admin rights (Firestore rules, FastAPI `require_admin`).
Nothing here reads or writes Firestore profiles: existing `users/{uid}` docs are left untouched.
"""
from typing import Any, Literal

from app.auth import email_in_domain

Role = Literal["admin", "student"]


class RoleError(ValueError):
    """Invalid request (bad arguments, off-domain or unverified account)."""


def grant_role(
    auth_mod: Any,
    *,
    role: str,
    domain: str,
    uid: str | None = None,
    email: str | None = None,
    dry_run: bool = False,
) -> dict:
    """Set or clear the admin claim for one user. `auth_mod` is the Admin SDK auth module (or a fake)."""
    if role not in ("admin", "student"):
        raise RoleError("role must be 'admin' or 'student'")
    if bool(uid) == bool(email):
        raise RoleError("give exactly one of uid or email")
    if not domain:
        raise RoleError("COLLEGE_DOMAIN is not configured")

    try:
        user = auth_mod.get_user(uid) if uid else auth_mod.get_user_by_email(email)
    except auth_mod.UserNotFoundError as exc:
        raise LookupError("user not found") from exc

    if not user.email or not email_in_domain(user.email, domain):
        raise RoleError(f"{user.email or 'user'} is not on the @{domain} domain")
    if user.email_verified is not True:
        raise RoleError(f"{user.email} has not verified their email")

    claims = dict(user.custom_claims or {})
    before = claims.get("role")
    if role == "admin":
        claims["role"] = "admin"
    else:
        claims.pop("role", None)
    changed = (before == "admin") != (role == "admin")

    result = {"uid": user.uid, "email": user.email, "role": role, "changed": changed, "dry_run": dry_run}
    if changed and not dry_run:
        auth_mod.set_custom_user_claims(user.uid, claims)
        # Existing sessions pick the new claim up at the next token refresh.
        auth_mod.revoke_refresh_tokens(user.uid)
    return result
