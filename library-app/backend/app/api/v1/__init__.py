from fastapi import APIRouter, Depends

from app.auth import CurrentUser, require_user

router = APIRouter()


@router.get("/me")
def me(user: CurrentUser = Depends(require_user)):
    return {"uid": user.uid, "email": user.email, "role": user.role}
