from fastapi import APIRouter, Depends

from app.auth import require_google_oidc

router = APIRouter()


@router.post("/ping")
def ping(_: dict = Depends(require_google_oidc)):
    return {"ok": True}
