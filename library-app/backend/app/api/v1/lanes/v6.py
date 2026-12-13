from datetime import datetime

from fastapi import APIRouter, Depends

from app.auth import CurrentUser, require_roles
from app.cms.deps import get_store
from app.ops.deps import get_now

# Routes of lane V6: declare full paths here (e.g. "/clubs/..."); mounted under /v1. The lane owns this file.
router = APIRouter()


def get_news_sources() -> list:
    from app.jobs.news_sources import default_sources

    return default_sources()  # offline fixture unless TECH_WEEKLY_LIVE=1


def get_note_model():
    from app.jobs.tech_weekly import MockModel

    return MockModel()  # the assistant ModelPort replaces this seam later


@router.post("/admin/tech-weekly/draft")
def draft_tech_weekly(user: CurrentUser = Depends(require_roles("admin", "editor")), store=Depends(get_store),
                      now: datetime = Depends(get_now), sources=Depends(get_news_sources), model=Depends(get_note_model)):
    """Refreshes the candidates of this week's DRAFT issue. Never publishes."""
    from app.jobs.tech_weekly import run_draft

    return run_draft(store, sources, model, now)
