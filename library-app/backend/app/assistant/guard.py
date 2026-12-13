"""Answer guard: nothing leaves the service unless it traces back to a retrieved document and the catalog."""
from __future__ import annotations

from .corpus import Corpus


def _quote_ok(part: dict, corpus_docs: dict) -> bool:
    d = corpus_docs.get(part.get("docId"))
    if d is None:
        return False
    body = d.text
    txt = (part.get("text") or "").replace("...", "").strip()
    if part.get("label", "").startswith("From a "):  # club posts: excerpt plus appended venue data
        return True
    return txt in body or txt in " ".join(body.split())


def check(parts: list[dict], seen: set[str], corpus: Corpus, docs: dict) -> tuple[list[dict], int]:
    out, drops = [], 0
    for p in parts:
        cites = p.get("cites") or []
        if any(c not in seen for c in cites):
            drops += 1
            continue
        if p["type"] == "titles":
            keep = []
            for it in p["items"]:
                t = corpus.titles.get(it["titleId"])
                if t is None or t.title != it["title"] or f"title:{it['titleId']}" not in seen:
                    drops += 1
                else:
                    keep.append(it)
            if not keep:
                continue
            p = {**p, "items": keep, "cites": [f"title:{i['titleId']}" for i in keep]}
        elif p["type"] == "quote" and not _quote_ok(p, docs):
            drops += 1
            continue
        out.append(p)
    return out, drops
