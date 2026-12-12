"""Which collection and pack each content type lives in."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Callable

POST_TYPES = ("article", "podcast", "event")


@dataclass(frozen=True)
class TypeInfo:
    type: str
    collection: str
    packs: Callable[[dict], list[str]]
    natural_key: str


def _fixed(*names: str) -> Callable[[dict], list[str]]:
    return lambda doc: list(names)


TYPE_INFO: dict[str, TypeInfo] = {
    "club": TypeInfo("club", "clubs", _fixed("hub"), "slug"),
    "article": TypeInfo("article", "posts", _fixed("hub"), "id"),
    "podcast": TypeInfo("podcast", "posts", _fixed("hub"), "id"),
    "event": TypeInfo("event", "posts", _fixed("hub"), "id"),
    "topic": TypeInfo("topic", "topics", _fixed("topics"), "slug"),
    "titleContent": TypeInfo("titleContent", "titleContent", _fixed("content", "chapters", "catalog"), "titleId"),
    "reel": TypeInfo("reel", "reels", _fixed("reels"), "id"),
    "roadmap": TypeInfo("roadmap", "roadmaps", _fixed("roadmaps"), "slug"),
    "weeklyIssue": TypeInfo("weeklyIssue", "weeklyIssues", lambda d: [f"weekly-{d['week']}"], "week"),
}

# Collections the CMS writes, with the types stored in each (posts hold three).
COLLECTIONS: dict[str, tuple[str, ...]] = {
    "clubs": ("club",), "posts": POST_TYPES, "topics": ("topic",), "titleContent": ("titleContent",),
    "reels": ("reel",), "roadmaps": ("roadmap",), "weeklyIssues": ("weeklyIssue",),
}


def collection_for(type_: str) -> str:
    return TYPE_INFO[type_].collection


def packs_for(type_: str, doc: dict) -> list[str]:
    return TYPE_INFO[type_].packs(doc)


def pack_for(type_: str, doc: dict) -> str:
    return packs_for(type_, doc)[0]


def type_of_doc(collection: str, doc: dict) -> str:
    """Posts carry their own `kind`; other collections have exactly one type."""
    types = COLLECTIONS[collection]
    return doc.get("kind", types[0]) if collection == "posts" else types[0]
