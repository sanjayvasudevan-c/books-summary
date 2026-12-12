from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app import roles
from app.auth import CurrentUser, require_admin
from app.firebase import init_firebase
from app.settings import Settings, get_settings

router = APIRouter()


def get_auth_module():
    """Test seam: the firebase_admin.auth module, initialised."""
    from firebase_admin import auth

    init_firebase()
    return auth


def write_audit(entry: dict) -> None:
    """Test seam: append to the server-only auditLog collection."""
    from datetime import datetime, timezone

    from firebase_admin import firestore

    init_firebase()
    firestore.client().collection("auditLog").add({**entry, "at": datetime.now(timezone.utc)})


class RoleRequest(BaseModel):
    email: str | None = None
    uid: str | None = None
    role: Literal["admin", "editor", "club_owner", "student"]
    clubId: str | None = None


@router.post("/roles")
def set_role(
    body: RoleRequest,
    user: CurrentUser = Depends(require_admin),
    settings: Settings = Depends(get_settings),
):
    """Admin-only: grant or revoke the admin claim. Never callable with a client-written role."""
    auth_mod = get_auth_module()
    if body.uid == user.uid:
        raise HTTPException(status_code=403, detail="cannot_change_own_role")
    try:
        result = roles.grant_role(
            auth_mod, role=body.role, domain=settings.college_domain, uid=body.uid, email=body.email, club_id=body.clubId
        )
    except LookupError:
        raise HTTPException(status_code=404, detail="user_not_found")
    except roles.RoleError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    if result["uid"] == user.uid:
        raise HTTPException(status_code=403, detail="cannot_change_own_role")
    write_audit(
        {"actorUid": user.uid, "action": "role.set", "target": result["uid"], "summary": f"role={body.role}" + (f" club={body.clubId}" if body.clubId else "")}
    )
    return result
