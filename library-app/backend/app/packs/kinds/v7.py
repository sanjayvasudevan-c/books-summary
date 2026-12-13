"""Search kind of lane V7: `reel`. One doc per published reel card (headline, body, bullets, quiz, stat and myth text).

The client opens the Reels pager for a result. Reel text is our own content, written or edited by the admin team.
"""
from __future__ import annotations

from typing import Iterable

from app.packs.search_kinds import MAX_TEXT, PackSource, SearchKindDef

TEXT_FIELDS = ("body", "front", "back", "statValue", "statUnit", "statCaption", "myth", "fact")


def _reel_docs(source: PackSource) -> Iterable[dict]:
    for r in source.pack("reels") or []:
        if not isinstance(r, dict) or not isinstance(r.get("id"), str) or not isinstance(r.get("headline"), str):
            continue
        parts = [r["headline"]] + [r[k] for k in TEXT_FIELDS if isinstance(r.get(k), str)]
        parts += [b for b in r.get("bullets") or [] if isinstance(b, str)]
        doc = {
            "id": r["id"],
            "title": r["headline"],
            "text": " ".join(p.strip() for p in parts if p.strip())[:MAX_TEXT],
            "topics": [t for t in r.get("topics") or [] if isinstance(t, str)],
        }
        if isinstance(r.get("titleId"), str) and r["titleId"]:
            doc["titleId"] = r["titleId"]
        yield doc


# Search kinds of lane V7. The lane owns this file.
KINDS: list[SearchKindDef] = [SearchKindDef("reel", "Reels", 50, _reel_docs)]
