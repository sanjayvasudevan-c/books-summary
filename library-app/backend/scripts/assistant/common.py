"""Shared helpers for the assistant training, export and eval scripts (training-time only; never imported by the API)."""
from __future__ import annotations

import random
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(BACKEND))

from app.assistant import devpacks, golden  # noqa: E402
from app.assistant.corpus import build_corpus  # noqa: E402
from app.assistant.lexicon import Lexicon  # noqa: E402
from app.assistant.passages import passage_text  # noqa: E402
from app.assistant.synth import generate, norm  # noqa: E402
from tests import v9_golden_world as gw  # noqa: E402

BASE_MODEL = "sentence-transformers/all-MiniLM-L6-v2"
OUT = BACKEND / "models" / "assistant-v1"
MAX_LEN = 64


def training_packs() -> dict:
    """All 4,222 catalog titles + books.json content + chapter notes, plus roadmaps, club hub and Tech Weekly."""
    books = gw._books(devpacks.read_books())
    packs = devpacks.build_packs(devpacks.read_titles(), books)
    packs["roadmaps"], packs["hub"] = gw.roadmaps(), gw.hub()
    for name, pk in gw.weekly():
        packs[name] = pk
    return packs


def intent_rows(corpus, lex, exclude, cap=2400, fills=16):
    return generate(corpus, lex, exclude, cap=cap, max_fills=fills)


def _short(t: str) -> str:
    import re
    return re.split(r"\s*[:–—]\s+", t, maxsplit=1)[0]


def _typo(w: str, rng: random.Random) -> str:
    if len(w) < 6:
        return w
    j = rng.randrange(1, len(w) - 2)
    return w[:j] + w[j + 1] + w[j] + w[j + 2:]


def contrastive_pairs(corpus, exclude, cap=2400, seed=9) -> list[tuple[str, str, str]]:
    """(query, passage, doc_id): natural queries -> the passage that answers them, generated from the packs only."""
    rng = random.Random(seed)
    docs = {d.id: d for d in corpus.docs}
    pairs: list[tuple[str, str, str]] = []

    def add(q: str, doc_id: str) -> None:
        q = " ".join(q.split())
        if q and norm(q) not in exclude and doc_id in docs:
            pairs.append((q, passage_text(docs[doc_id]), doc_id))

    tids = sorted(corpus.titles)
    rich = [t for t in tids if corpus.coverage[t] != "catalog_only"]
    plain = [t for t in tids if corpus.coverage[t] == "catalog_only"]
    rng.shuffle(plain)
    for tid in rich + plain[:700]:
        t = corpus.titles[tid]
        short = _short(t.title)
        add(short, f"title:{tid}")
        sur = (t.authors.split(";")[0].split() or [""])[0]
        if sur:
            add(f"{short} {sur}", f"title:{tid}")
        if rng.random() < 0.5:
            add(" ".join(_typo(w, rng) for w in short.lower().split()), f"title:{tid}")
        if t.topics:
            name = (corpus.topics.get(t.topics[0]) or {}).get("name") or t.topics[0].replace("-", " ")
            add(rng.choice(["books on {}", "{} book", "i need a book for {}", "{} textbook"]).format(name), f"title:{tid}")
    for tid, row in corpus.content.items():
        sid = f"summary:{tid}#0"
        if isinstance(row.get("hook"), str):
            add(row["hook"], sid)
        for kt in (row.get("keyTopics") or [])[:3]:
            if isinstance(kt, str):
                add(rng.choice(["what is {}", "{}", "explain {}", "book that covers {}"]).format(kt.lower()[:60]), sid)
        add(f"what is {_short(corpus.titles[tid].title)} about", sid)
    for tid, chapters in corpus.chapters.items():
        for ch in rng.sample(chapters, min(3, len(chapters))):
            name = ch.split(". ", 1)[-1][:60]
            if len(name) > 4:
                add(rng.choice(["chapter on {}", "{}", "which book covers {}"]).format(name.lower()), f"contents:{tid}")
    for tid, notes in corpus.notes.items():
        for n in notes:
            add(rng.choice(["{}", "what is {}", "explain {}", "how does {} work"]).format(n["title"].lower()), f"chapterNote:{tid}#{n['n']}")
    for d in corpus.docs:
        if d.kind == "stage":
            stage = d.title.split(": ", 1)[-1]
            add(f"books for {stage.lower()}", d.id)
            add(f"learn {stage.lower()}", d.id)
        elif d.kind == "roadmap":
            add(f"{d.title} roadmap", d.id)
            add(f"how to become a {d.title.lower()}", d.id)
        elif d.kind == "post" and d.id.endswith("#0"):
            add(d.title.lower(), d.id)
    rng.shuffle(pairs)
    return pairs[:cap]
