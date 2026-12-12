from fastapi import APIRouter, Depends

from app.api.v1.admin import router as admin_router
from app.auth import CurrentUser, require_user

router = APIRouter()
router.include_router(admin_router, prefix="/admin")


@router.get("/me")
def me(user: CurrentUser = Depends(require_user)):
    return {"uid": user.uid, "email": user.email, "role": user.role, **({"clubId": user.club_id} if user.club_id else {})}
