from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from app.assistant.deps import get_assistant
from app.assistant.service import Assistant, BadQuery, RateLimited
from app.auth import CurrentUser, require_admin, require_user

# Routes of lane V9: declare full paths here (e.g. "/clubs/..."); mounted under /v1. The lane owns this file.
router = APIRouter()


class AskContext(BaseModel):
    titleId: str | None = Field(None, max_length=20)
    topic: str | None = Field(None, max_length=80)
    roadmapId: str | None = Field(None, max_length=80)
    intent: str | None = Field(None, max_length=40)


class AskBody(BaseModel):
    q: str
    context: AskContext | None = None


@router.post("/assistant/ask")
def ask(body: AskBody, user: CurrentUser = Depends(require_user), bot: Assistant = Depends(get_assistant)):
    try:
        return bot.ask(user.uid, body.q, body.context.model_dump() if body.context else None)
    except BadQuery:
        raise HTTPException(status_code=422, detail="bad_query")
    except RateLimited as e:
        return JSONResponse({"detail": "rate_limited"}, status_code=429, headers={"Retry-After": str(e.retry_after)})
    except HTTPException:
        raise
    except Exception:  # noqa: BLE001 - index failures degrade to the client's local search
        raise HTTPException(status_code=503, detail="index_unavailable")


@router.get("/admin/assistant/stats")
def stats(user: CurrentUser = Depends(require_admin), bot: Assistant = Depends(get_assistant)):
    return {"index": bot.holder.stats(), "counters": bot.counters.snapshot()}
