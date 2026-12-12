"""Assign vocabulary topics to titles. Human edits always win; nothing here calls a model."""
from __future__ import annotations

import json
import re
from typing import Iterable

from app.topics.vocab import MAX_ALIAS_TOKENS, Vocab, normalise_phrase

CAP = 12
MAX_DDC = 2
MAX_SUMMARY = 8
MAX_LLM = 5
RANK = {"admin": 0, "summary": 1, "ddc": 2, "llm": 3}
_DDC = re.compile(r"^\s*(\d+)(\.\d+)?")


def ddc_number(call_no: str | None) -> str | None:
    """Leading DDC number of a call number, left-padded to 3 integer digits (Excel drops the leading zeros)."""
    m = _DDC.match(call_no or "")
    if not m:
        return None
    return m.group(1).zfill(3) + (m.group(2) or "")


def ddc_topics(call_no: str | None, vocab: Vocab, removed: set[str] = frozenset()) -> list[str]:
    num = ddc_number(call_no)
    if not num:
        return []
    best = 0
    hits: list[str] = []
    for prefix, slug in vocab.ddc_index:  # longest prefixes first
        if len(prefix) < best:
            break
        if slug not in removed and num.startswith(prefix):  # a removed topic falls back to the next-longest prefix
            best = len(prefix)
            if slug not in hits:
                hits.append(slug)
    return sorted(hits)[:MAX_DDC]


def _phrases(texts: Iterable[str], vocab: Vocab) -> dict[str, int]:
    """slug -> score, from every vocabulary phrase found as a whole-word run in any text."""
    scores: dict[str, int] = {}
    for text in texts:
        toks = normalise_phrase(text).split()
        for i in range(len(toks)):
            for n in range(1, min(MAX_ALIAS_TOKENS, len(toks) - i) + 1):
                slug = vocab.alias_index.get(" ".join(toks[i:i + n]))
                if slug:
                    # longer phrases are more specific; leaves beat area topics
                    bonus = 0 if vocab.topics[slug].parent else -2
                    scores[slug] = scores.get(slug, 0) + 10 * n + bonus
    return scores


def summary_topics(title: dict, content: dict | None, vocab: Vocab) -> list[str]:
    texts = [title.get("title") or ""]
    for key in ("keyTopics", "subjectsServed"):
        v = (content or {}).get(key) or []
        texts.extend(v if isinstance(v, list) else [str(v)])
    scores = _phrases(texts, vocab)
    return [s for s, _ in sorted(scores.items(), key=lambda kv: (-kv[1], kv[0]))][:MAX_SUMMARY]


def _sort_key(e: dict) -> tuple[int, str]:
    return (RANK.get(e["source"], 9), e["slug"])


def tag_title(title: dict, content: dict | None, vocab: Vocab, *, existing: list[dict], removed: set[str]) -> list[dict]:
    admin = [{"slug": e["slug"], "source": "admin"} for e in existing if e.get("source") == "admin"]
    seen = {e["slug"] for e in admin}
    fresh: list[dict] = []
    for slug in summary_topics(title, content, vocab):
        fresh.append({"slug": slug, "source": "summary"})
    for slug in ddc_topics(title.get("callNoClean") or title.get("callNo"), vocab, removed):
        fresh.append({"slug": slug, "source": "ddc"})
    # llm entries cannot be recomputed here: they persist until a newer llm result replaces them
    fresh.extend({"slug": e["slug"], "source": "llm"} for e in existing if e.get("source") == "llm")
    others: list[dict] = []
    for e in sorted(fresh, key=_sort_key):
        if e["slug"] in seen or e["slug"] in removed:
            continue
        seen.add(e["slug"])
        others.append(e)
    admin.sort(key=_sort_key)
    return admin + others[: max(0, CAP - len(admin))]


def build_batch_requests(untagged: list[dict], vocab: Vocab, max_slugs: int = 400) -> list[dict]:
    """JSONL records for a later cheap-model Message Batch. File-only: nothing is sent from here."""
    slugs = sorted(vocab.topics)[:max_slugs]
    out = []
    for t in untagged:
        prompt = (
            "Choose up to 5 topics for this library book. Answer with JSON {\"slugs\": [...]} using only the allowed slugs.\n"
            f"Title: {t.get('title', '')}\nAuthors: {t.get('authors', '')}\nCall number: {t.get('callNoClean') or t.get('callNo') or ''}\n"
            f"Department: {t.get('department') or t.get('dept') or ''}"
        )
        out.append({"custom_id": t["id"], "prompt": prompt, "allowed_slugs": slugs})
    return out


def apply_llm_results(lines: Iterable[str], vocab: Vocab, titles: dict[str, dict], stats: dict | None = None) -> list[dict]:
    """Parse results JSONL (`{custom_id, slugs}`) into per-title topic lists. Unknown slugs are rejected and counted."""
    st = stats if stats is not None else {}
    for k in ("rejected_slugs", "bad_lines", "unknown_titles", "titles"):
        st.setdefault(k, 0)
    out = []
    for line in lines:
        line = line.strip()
        if not line:
            continue
        try:
            rec = json.loads(line)
            tid, slugs = rec["custom_id"], rec["slugs"]
            assert isinstance(slugs, list)
        except (ValueError, KeyError, AssertionError, TypeError):
            st["bad_lines"] += 1
            continue
        title = titles.get(tid)
        if title is None:
            st["unknown_titles"] += 1
            continue
        existing = [dict(e) for e in title.get("topics") or []]
        have = {e["slug"] for e in existing}
        removed = set(title.get("topicsRemoved") or [])
        added: list[dict] = []
        for s in slugs:
            if s not in vocab.topics:
                st["rejected_slugs"] += 1
            elif s not in have and s not in removed and len(added) < MAX_LLM:
                have.add(s)
                added.append({"slug": s, "source": "llm"})
        merged = sorted(existing, key=_sort_key)
        merged = (merged + added)[:CAP] if len(existing) < CAP else merged
        merged.sort(key=_sort_key)
        if added:
            st["titles"] += 1
        out.append({"titleId": tid, "topics": merged, "added": [a["slug"] for a in added]})
    return out
