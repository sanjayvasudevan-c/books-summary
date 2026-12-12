"""Content, import, settings and sample-removal routes. Everything here is GET or POST (prod CORS allows only those)."""
from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from app.auth import CurrentUser, require_content_team, require_roles
from app.cms.audit import audit
from app.cms.books_json import import_books_json
from app.cms.deps import get_cms_service
from app.cms.importers import MAX_ROWS, TooManyRows, coerce_row, import_items
from app.cms.register import TooManyCopies, TooManyMissing, register_apply, register_diff
from app.cms.registry import POST_TYPES, TYPE_INFO, collection_for
from app.cms.service import CmsService, ContentInvalid, DocNotFound, PublishOutcome, UnknownTopic

router = APIRouter()
require_admin_or_editor = require_roles("admin", "editor")
require_admin_only = require_roles("admin")
SETTINGS = "settings"


class ValidateBody(BaseModel):
    value: dict
    publishing: bool = False


class IdsBody(BaseModel):
    ids: list[str]


class ImportBody(BaseModel):
    rows: list
    mode: Literal["draft", "publish"] = "draft"
    format: Literal["rows", "csv", "books-json"] = "rows"


class RegisterBody(BaseModel):
    titles: list[dict]
    copies: list[dict]
    apply: bool = False
    allowMissing: bool = False


class TopicsBody(BaseModel):
    add: list[str] = []
    remove: list[str] = []


class SettingsBody(BaseModel):
    value: dict


def _issues(issues) -> list[list[str]]:
    return [[f, c] for f, c in issues]


def _invalid(exc: ContentInvalid) -> JSONResponse:
    return JSONResponse(status_code=422, content={"detail": "content_invalid", "issues": _issues(exc.issues)})


def _type(type_: str) -> str:
    if type_ not in TYPE_INFO:
        raise HTTPException(status_code=404, detail="unknown_type")
    return type_


def _can_manage(user: CurrentUser, svc: CmsService, type_: str, id_: str) -> None:
    """admin/editor manage everything; a club owner only posts of their own club (checked on the stored doc)."""
    if user.role in ("admin", "editor"):
        return
    if type_ not in POST_TYPES:
        raise HTTPException(status_code=403, detail="role_required")
    doc = svc.store.get(collection_for(type_), id_)
    if doc is None:
        raise HTTPException(status_code=404, detail=DocNotFound.code)
    if not user.club_id or doc.get("clubId") != user.club_id:
        raise HTTPException(status_code=403, detail="not_your_club")


def _outcome(o: PublishOutcome) -> dict:
    return {"id": o.id, "status": o.status, "ok": o.ok, "issues": _issues(o.issues), "packs": o.packs}


@router.post("/content/run-due")
def run_due(user: CurrentUser = Depends(require_admin_or_editor), svc: CmsService = Depends(get_cms_service)):
    return {"results": [_outcome(o) for o in svc.publish_due(actor=user.uid)]}


@router.post("/content/remove-samples")
def remove_samples(user: CurrentUser = Depends(require_admin_only), svc: CmsService = Depends(get_cms_service)):
    return svc.remove_samples(user.uid)


@router.post("/content/{type_}/validate")
def validate_content(type_: str, body: ValidateBody, user: CurrentUser = Depends(require_content_team),
                     svc: CmsService = Depends(get_cms_service)):
    if type_ != SETTINGS:
        _type(type_)
    if user.role == "club_owner" and type_ not in POST_TYPES:
        raise HTTPException(status_code=403, detail="role_required")
    issues = svc.validate_doc(type_, body.value, body.publishing)
    return {"ok": not issues, "issues": _issues(issues)}


@router.post("/content/{type_}/approve")
def approve(type_: str, body: IdsBody, user: CurrentUser = Depends(require_content_team),
            svc: CmsService = Depends(get_cms_service)):
    _type(type_)
    for id_ in body.ids:
        _can_manage(user, svc, type_, id_)
    return {"results": [_outcome(o) for o in svc.approve(type_, body.ids, user.uid)]}


@router.post("/content/{type_}/{id_}/publish")
def publish(type_: str, id_: str, defer: bool = False, user: CurrentUser = Depends(require_content_team),
            svc: CmsService = Depends(get_cms_service)):
    _type(type_)
    _can_manage(user, svc, type_, id_)
    try:
        return _outcome(svc.publish(type_, id_, user.uid, defer))
    except DocNotFound:
        raise HTTPException(status_code=404, detail=DocNotFound.code)
    except ContentInvalid as exc:
        return _invalid(exc)


@router.post("/content/{type_}/{id_}/unpublish")
def unpublish(type_: str, id_: str, defer: bool = False, user: CurrentUser = Depends(require_content_team),
              svc: CmsService = Depends(get_cms_service)):
    _type(type_)
    _can_manage(user, svc, type_, id_)
    try:
        return _outcome(svc.unpublish(type_, id_, user.uid, defer))
    except DocNotFound:
        raise HTTPException(status_code=404, detail=DocNotFound.code)


@router.post("/import/register")
def import_register(body: RegisterBody, user: CurrentUser = Depends(require_admin_only),
                    svc: CmsService = Depends(get_cms_service)):
    try:
        if not body.apply:
            d = register_diff(svc.store, body.titles, body.copies)
            return {"applied": False, "summary": d.summary, "samples": d.samples}
        out = register_apply(svc.store, body.titles, body.copies, allow_missing=body.allowMissing)
    except TooManyCopies:
        raise HTTPException(status_code=413, detail="too_many_rows")
    except TooManyMissing:
        raise HTTPException(status_code=409, detail="too_many_missing")
    audit(svc.store, {"actorUid": user.uid, "action": "import.register", "target": "books",
                      "summary": f"written={out['written']} new={out['copies_new']} missing={out['copies_missing']}"})
    return {"applied": True, "summary": out}


@router.post("/import/{type_}")
def import_content(type_: str, body: ImportBody, user: CurrentUser = Depends(require_admin_or_editor),
                   svc: CmsService = Depends(get_cms_service)):
    if type_ not in TYPE_INFO:
        raise HTTPException(status_code=404, detail="unknown_type")
    if user.role != "admin" and type_ == "club":
        raise HTTPException(status_code=403, detail="admin_required")
    if body.format == "books-json" and type_ != "titleContent":
        raise HTTPException(status_code=422, detail="bad_format")
    try:
        if body.format == "books-json":
            res = import_books_json(svc, body.rows, mode=body.mode, actor=user.uid)
        else:
            rows = [coerce_row(type_, r) if body.format == "csv" and isinstance(r, dict) else r for r in body.rows]
            res = import_items(svc, type_, rows, mode=body.mode, actor=user.uid, max_rows=MAX_ROWS)
    except TooManyRows:
        raise HTTPException(status_code=413, detail="too_many_rows")
    out = res.to_json()
    audit(svc.store, {"actorUid": user.uid, "action": "import.rows", "target": type_,
                      "summary": f"created={len(res.created)} updated={len(res.updated)} rejected={len(res.rejected)} published={len(res.published)}"})
    return out


@router.post("/settings")
def save_settings(body: SettingsBody, user: CurrentUser = Depends(require_admin_only),
                  svc: CmsService = Depends(get_cms_service)):
    try:
        return svc.save_settings(body.value, user.uid)
    except ContentInvalid as exc:
        return _invalid(exc)


@router.post("/titles/{title_id}/topics")
def title_topics(title_id: str, body: TopicsBody, user: CurrentUser = Depends(require_admin_or_editor),
                 svc: CmsService = Depends(get_cms_service)):
    try:
        return {"topics": svc.set_title_topics(title_id, body.add, body.remove, user.uid)}
    except DocNotFound:
        raise HTTPException(status_code=404, detail="title_not_found")
    except UnknownTopic as exc:
        return JSONResponse(status_code=422, content={"detail": "unknown_topic", "slugs": exc.slugs})
