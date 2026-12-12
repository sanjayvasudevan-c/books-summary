from fastapi import APIRouter, Depends

from app.auth import require_google_oidc
from datetime import datetime

from app.cms.deps import get_cms_service, get_store
from app.ops.deps import get_notifier, get_now
from app.ops.service import run_morning

router = APIRouter()


@router.post("/ping")
def ping(_: dict = Depends(require_google_oidc)):
    return {"ok": True}


@router.post("/jobs/publish-due")
def publish_due(_: dict = Depends(require_google_oidc), svc=Depends(get_cms_service)):
    done = svc.publish_due(actor="scheduler")
    return {"published": [o.id for o in done if o.ok], "failed": [o.id for o in done if not o.ok]}


@router.post("/jobs/morning")
def morning(_: dict = Depends(require_google_oidc), store=Depends(get_store), notifier=Depends(get_notifier),
            now: datetime = Depends(get_now)):
    return run_morning(store, notifier, now)


@router.post("/jobs/nightly")
def nightly(_: dict = Depends(require_google_oidc), store=Depends(get_store), now: datetime = Depends(get_now)):
    from app.ops.service import run_nightly_stats

    return run_nightly_stats(store, now)
