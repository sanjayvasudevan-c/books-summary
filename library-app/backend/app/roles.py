"""Role management via the `role` Firebase custom claim.

The claim is the only authority for admin rights (Firestore rules, FastAPI `require_admin`).
Nothing here reads or writes Firestore profiles: existing `users/{uid}` docs are left untouched.
"""
from typing import Any, Literal

from app.auth import email_in_domain

Role = Literal["admin", "editor", "club_owner", "student"]
ASSIGNABLE = ("admin", "editor", "club_owner", "student")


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
    club_id: str | None = None,
) -> dict:
    """Set or clear the admin claim for one user. `auth_mod` is the Admin SDK auth module (or a fake)."""
    if role not in ASSIGNABLE:
        raise RoleError("role must be one of admin, editor, club_owner, student")
    club_id = (club_id or "").strip() or None
    if role == "club_owner" and not club_id:
        raise RoleError("club_owner needs a clubId")
    if role != "club_owner" and club_id:
        raise RoleError("clubId is only for club_owner")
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
    before_club = claims.get("clubId")
    if role == "student":
        claims.pop("role", None)
    else:
        claims["role"] = role
    if role == "club_owner":
        claims["clubId"] = club_id
    else:
        claims.pop("clubId", None)
    changed = before != claims.get("role") or before_club != claims.get("clubId")

    result = {"uid": user.uid, "email": user.email, "role": role, "changed": changed, "dry_run": dry_run}
    if club_id:
        result["clubId"] = club_id
    if changed and not dry_run:
        auth_mod.set_custom_user_claims(user.uid, claims)
        # Existing sessions pick the new claim up at the next token refresh.
        auth_mod.revoke_refresh_tokens(user.uid)
    return result
