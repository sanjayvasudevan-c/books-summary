from fastapi import APIRouter, Depends

from app.auth import require_google_oidc
from datetime import datetime

from app.cms.deps import get_cms_service, get_optional_cms_service, get_store
from app.ops.deps import get_notifier, get_now
from app.ops.service import publish_due_step, run_morning, run_nightly_stats

router = APIRouter()


@router.post("/ping")
def ping(_: dict = Depends(require_google_oidc)):
    return {"ok": True}


@router.post("/jobs/publish-due")  # manual / legacy trigger; the scheduler no longer has a job for it (morning and nightly run it)
def publish_due(_: dict = Depends(require_google_oidc), svc=Depends(get_cms_service)):
    done = svc.publish_due(actor="scheduler")
    return {"published": [o.id for o in done if o.ok], "failed": [o.id for o in done if not o.ok]}


@router.post("/jobs/morning")
def morning(_: dict = Depends(require_google_oidc), store=Depends(get_store), notifier=Depends(get_notifier),
            now: datetime = Depends(get_now), cms=Depends(get_optional_cms_service)):
    return {**run_morning(store, notifier, now), "publishDue": publish_due_step(cms)}


@router.post("/jobs/nightly")
def nightly(_: dict = Depends(require_google_oidc), store=Depends(get_store), now: datetime = Depends(get_now),
            cms=Depends(get_optional_cms_service)):
    # Shelf model, Monday Tech Weekly draft and Sunday recap hook in here in later phases.
    return {**run_nightly_stats(store, now), "publishDue": publish_due_step(cms)}

# --- V6 begin --- (append-only: lane V6 adds its scheduler hooks here and nowhere else)
@router.post("/jobs/weekly")  # reserved `library-weekly` scheduler job (Monday 06:00): drafts Tech Weekly candidates, never publishes
def weekly(_: dict = Depends(require_google_oidc), store=Depends(get_store), now: datetime = Depends(get_now)):
    from app.jobs.news_sources import default_sources
    from app.jobs.tech_weekly import MockModel, run_draft

    return {"techWeekly": run_draft(store, default_sources(), MockModel(), now)}


# --- V6 end ---

# --- V7 begin --- (append-only: lane V7 adds its scheduler hooks here and nowhere else)
# --- V7 end ---

# --- V8 begin --- (append-only: lane V8 adds its scheduler hooks here and nowhere else)
# Roadmap suggestion recompute rides on the nightly job (3-job budget): the V8 handler replaces the nightly route and
# runs the original first, so the response keeps every earlier key and gains "roadmaps".
from app.roadmaps.service import recompute_step  # noqa: E402

router.routes[:] = [r for r in router.routes if getattr(r, "path", "") != "/jobs/nightly"]


@router.post("/jobs/nightly")
def nightly_with_roadmaps(_: dict = Depends(require_google_oidc), store=Depends(get_store), now: datetime = Depends(get_now),
                          cms=Depends(get_optional_cms_service)):
    return {**nightly(_, store, now, cms), "roadmaps": recompute_step(cms, now.year)}
# --- V8 end ---

# --- V9 begin --- (append-only: lane V9 adds its scheduler hooks here and nowhere else)
# --- V9 end ---
