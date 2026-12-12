from fastapi import APIRouter, Depends

from app.auth import require_google_oidc
from app.cms.deps import get_cms_service

router = APIRouter()


@router.post("/ping")
def ping(_: dict = Depends(require_google_oidc)):
    return {"ok": True}


@router.post("/jobs/publish-due")
def publish_due(_: dict = Depends(require_google_oidc), svc=Depends(get_cms_service)):
    done = svc.publish_due(actor="scheduler")
    return {"published": [o.id for o in done if o.ok], "failed": [o.id for o in done if not o.ok]}
