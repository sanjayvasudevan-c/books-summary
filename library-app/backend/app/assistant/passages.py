"""The text a document is embedded as. Shared by training (scripts/assistant/train.py) and serving so they always agree."""
from __future__ import annotations

import hashlib

from .corpus import Doc


def passage_text(d: Doc) -> str:
    if d.kind == "title":
        topics = " ".join(t.replace("-", " ") for t in d.topics[:4])
        return f"{d.title} by {d.authors}. {topics}".strip() if d.authors else f"{d.title}. {topics}".strip()
    return d.text


def passage_hash(text: str) -> str:
    return hashlib.sha1(text.encode("utf-8")).hexdigest()[:12]
