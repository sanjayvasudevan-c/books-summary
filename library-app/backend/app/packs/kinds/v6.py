"""Search kinds of lane V6: `post` (articles split by heading, podcast notes, events) and `weekly` (Tech Weekly items).

Doc ids carry the post kind so the client can open the right screen: `article:<postId>#<n>`, `podcast:<postId>`,
`event:<postId>`, and `<week>#<n>` for weekly items. Both kinds are untrusted content for the assistant.
"""
from __future__ import annotations

import re
from typing import Iterable

from app.packs.search_kinds import MAX_TEXT, PackSource, SearchKindDef

CHUNK_WORDS = 200


def _plain(md: str) -> str:
    s = re.sub(r"```.*?```", " ", md, flags=re.S)
    s = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", s)
    return re.sub(r"[#*`>_-]+", " ", s)


def _chunks(body: str) -> list[tuple[str, str]]:
    """(heading, text) pieces: split at `#` headings, then at about 200 words."""
    parts, head, buf = [], "", []
    for line in body.splitlines():
        m = re.match(r"^#{1,3}\s+(.*)", line)
        if m:
            if buf:
                parts.append((head, " ".join(buf)))
            head, buf = m.group(1).strip(), []
        else:
            buf.append(line)
    parts.append((head, " ".join(buf)))
    out = []
    for h, raw in parts:
        words = _plain(raw).split()
        for i in range(0, len(words), CHUNK_WORDS):
            out.append((h, " ".join(words[i:i + CHUNK_WORDS])))
    return [(h, t) for h, t in out if t.strip()]


def build_posts(source: PackSource) -> Iterable[dict]:
    clubs = {r["id"]: r.get("name", "") for r in (source.pack("hub") or []) if r.get("kind") == "club"}
    for r in source.pack("hub") or []:
        kind = r.get("kind")
        if kind not in ("article", "podcast", "event"):
            continue
        base = {"topics": [t for t in r.get("topics", []) if isinstance(t, str)], "parent": r.get("clubId", "")}
        if r.get("linkedTitleIds"):
            base["titleId"] = r["linkedTitleIds"][0]
        club = clubs.get(r.get("clubId"), "")
        if kind == "article":
            for n, (h, text) in enumerate(_chunks(r.get("body", ""))):
                yield {**base, "id": f"article:{r['id']}#{n}", "title": r["title"] + (f": {h}" if h else ""), "text": f"{club}. {text}"[:MAX_TEXT]}
        elif kind == "podcast":
            yield {**base, "id": f"podcast:{r['id']}", "title": r["title"], "text": f"{club}. {r.get('excerpt', '')} {_plain(r.get('showNotes', ''))}"[:MAX_TEXT]}
        else:
            yield {**base, "id": f"event:{r['id']}", "title": r["title"],
                   "text": f"{club}. {r.get('excerpt', '')} {r.get('venue', '')} {r.get('eventAt', '')}"[:MAX_TEXT]}


def build_weekly(source: PackSource) -> Iterable[dict]:
    """Reads the rows of every published issue from `source.pack("weekly")` (the search builder concatenates the weekly-<week> packs)."""
    for issue in source.pack("weekly") or []:
        for n, it in enumerate(issue.get("items", [])):
            d = {"id": f"{issue['week']}#{n}", "title": it["title"], "text": f"{it.get('note', '')} {it.get('source', '')}"[:MAX_TEXT],
                 "topics": [t for t in it.get("topics", []) if isinstance(t, str)], "parent": issue["week"]}
            if it.get("linkedTitleIds"):
                d["titleId"] = it["linkedTitleIds"][0]
            yield d


KINDS: list[SearchKindDef] = [
    SearchKindDef("post", "Articles and podcasts", 40, build_posts),
    SearchKindDef("weekly", "Tech Weekly", 60, build_weekly),
]
