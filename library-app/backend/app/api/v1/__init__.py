from fastapi import APIRouter, Depends

from app.api.v1.admin import router as admin_router
from app.api.v1.admin_content import router as admin_content_router
from app.api.v1.admin_packs import router as admin_packs_router
from app.api.v1.loans import router as loans_router
from app.auth import CurrentUser, require_user

router = APIRouter()
router.include_router(admin_router, prefix="/admin")
router.include_router(admin_packs_router, prefix="/admin")
router.include_router(admin_content_router, prefix="/admin")
router.include_router(loans_router, prefix="/loans")


@router.get("/me")
def me(user: CurrentUser = Depends(require_user)):
    return {"uid": user.uid, "email": user.email, "role": user.role, **({"clubId": user.club_id} if user.club_id else {})}
