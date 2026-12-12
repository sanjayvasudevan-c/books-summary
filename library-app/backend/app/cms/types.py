"""Shared types of the CMS spec engine (mirror of frontend/src/cms/types.ts)."""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Callable

Issue = tuple[str, str]  # (dotted field path, code)

CODES = (
    "required", "too_long", "too_short", "too_many", "too_few", "bad_url", "bad_option", "bad_ref", "bad_slug",
    "bad_number", "out_of_range", "bad_date", "past_date", "bad_type", "duplicate", "source_required",
)


@dataclass
class Ctx:
    title_ids: set[str] | None = None
    topic_slugs: set[str] | None = None
    club_ids: set[str] | None = None
    post_ids: set[str] | None = None
    stage_ids: set[str] | None = None
    issue_ids: set[str] | None = None
    now: str | None = None
    publishing: bool = False

    @staticmethod
    def from_json(d: dict | None) -> "Ctx":
        d = d or {}
        s = lambda k: set(d[k]) if d.get(k) is not None else None  # noqa: E731
        return Ctx(s("titleIds"), s("topicSlugs"), s("clubIds"), s("postIds"), s("stageIds"), s("issueIds"),
                   d.get("now"), bool(d.get("publishing")))


@dataclass
class ContentSpec:
    type: str
    collection: str
    natural_key: str
    fields: list[dict]
    variant_key: str | None = None
    variants: dict[str, list[dict]] | None = None
    extra: Callable[[dict, Ctx], list[Issue]] | None = None
    title_key: str = ""
