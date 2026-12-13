"""Synthetic training utterances: seed phrasings x entities sampled from the packs, delexicalised like at serve time.

Golden questions are never training data: pass their normalised forms in `exclude`. Output is deterministic.
"""
from __future__ import annotations

import random
import re

from .corpus import Corpus
from .intents import INTENTS, load_seed
from .lexicon import Lexicon, fold, toks

CAP = 3000
MAX_FILLS = 8
RAW_SHARE = 0.30
_PH = re.compile(r"\{(\w+)\}")


def norm(text: str) -> str:
    return " ".join(toks(text))


def _pools(c: Corpus, lex: Lexicon, rng: random.Random) -> dict[str, list[str]]:
    ids = sorted(c.titles)
    content = [t for t in ids if c.coverage.get(t) != "catalog_only"]
    pool = content * 3 + ids  # titles with content weigh more
    rng.shuffle(pool)
    pool = list(dict.fromkeys(pool + ids))[:400]
    topics = []
    for slug, t in sorted(c.topics.items()):
        topics.append(t.get("name") if isinstance(t.get("name"), str) else slug.replace("-", " "))
        topics.extend(a for a in (t.get("aliases") or [])[:1] if isinstance(a, str))
    roadmaps = sorted({r["title"] for r in c.roadmaps})
    stages = sorted({s["title"] for r in c.roadmaps for s in r.get("stages") or [] if isinstance(s, dict) and isinstance(s.get("title"), str)})
    return {
        "title": [c.titles[t].title for t in pool] or ["operating system concepts"], "tid": pool or ["T0001"], "topic": topics or ["operating systems"],
        "roadmap": roadmaps or ["devops"], "stage": stages or ["containers"], "club": sorted(lex.clubs) or ["tech circle"],
        "week": sorted({w["week"] for w in c.weekly}) or ["2026-W50"],
        "callno": sorted({(t.call_no or "").split(" ")[0] for t in c.titles.values() if t.call_no}) or ["005.43"],
        "n": [str(i) for i in range(1, 13)],
    }


def _typo(text: str, rng: random.Random) -> str:
    ws = text.split(" ")
    cand = [i for i, w in enumerate(ws) if len(w) >= 5 and w.isalpha()]
    if not cand:
        return text
    i = rng.choice(cand)
    w = ws[i]
    j = rng.randrange(1, len(w) - 2)
    ws[i] = w[:j] + w[j + 1] + w[j] + w[j + 2:]
    return " ".join(ws)


def generate(corpus: Corpus, lexicon: Lexicon, exclude: set[str] | frozenset[str] = frozenset(), seed: int = 9,
             cap: int = CAP, max_fills: int = MAX_FILLS) -> list[tuple[str, str]]:
    rng = random.Random(seed)
    pools = _pools(corpus, lexicon, rng)
    per_intent = cap // len(INTENTS)
    by_intent: dict[str, list[list[str]]] = {i: [] for i in INTENTS}
    for intent, tpl in load_seed():
        slots = _PH.findall(tpl)
        fills: list[str] = []
        if not slots:
            fills = [tpl]
        else:
            for _ in range(max_fills):
                fills.append(_PH.sub(lambda m: rng.choice(pools[m.group(1)]), tpl))
        by_intent[intent].append(fills)
    out: list[tuple[str, str]] = []
    seen: set[str] = set()
    for intent in INTENTS:
        rows: list[tuple[str, str]] = []
        depth = 0
        while len(rows) < per_intent and depth < max_fills:
            for fills in by_intent[intent]:
                if depth < len(fills) and len(rows) < per_intent:
                    raw = fold(fills[depth])
                    if norm(raw) in exclude:
                        continue
                    text = raw if rng.random() < RAW_SHARE else lexicon.extract(raw).masked
                    if rng.random() < 0.08:
                        text = _typo(text, rng)
                    if text not in seen:
                        seen.add(text)
                        rows.append((text, intent))
            depth += 1
        out.extend(rows)
    return out
