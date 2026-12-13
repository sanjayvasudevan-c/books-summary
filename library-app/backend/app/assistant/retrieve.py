"""Keyword-first retrieval (master design C3): in-house BM25 with field boosts and topic-alias expansion.

Embeddings are an optional later add-on: `EmbeddingPort` + `HybridRetriever` (BM25 and vectors fused with reciprocal
rank fusion) exist behind `ASSISTANT_EMBEDDINGS=1` plus a provider port; v1 ships no provider.
"""
from __future__ import annotations

import math
import os
import re
from dataclasses import dataclass
from typing import Mapping, Protocol

from .corpus import Corpus, Doc
from .text import tokenize

K1, B = 1.2, 0.75
BOOSTS = {"title": 3.0, "topics": 2.0, "authors": 1.5, "text": 1.0}
PER_TITLE = 3
RRF_K = 60
_TID = re.compile(r"\bT\d{4}\b", re.IGNORECASE)
_CALLNO = re.compile(r"\b(\d{3}(?:\.\d+)?)\b")


@dataclass
class Hit:
    doc: Doc
    score: float


class Retriever(Protocol):
    def search(self, query: str, k: int = 8, kinds: set[str] | None = None) -> list[Hit]: ...


class EmbeddingPort(Protocol):
    def embed(self, texts: list[str]) -> list[list[float]]: ...


def _fields(d: Doc) -> dict[str, list[str]]:
    topic_words = " ".join(t.replace("-", " ") for t in d.topics)
    return {"title": tokenize(d.title), "topics": tokenize(topic_words), "authors": tokenize(d.authors),
            "text": tokenize(d.text)}


class Bm25Retriever:
    def __init__(self, corpus: Corpus) -> None:
        self.corpus = corpus
        self.docs = corpus.docs
        self.postings: dict[str, dict[int, dict[str, int]]] = {}
        self.lens: list[dict[str, int]] = []
        totals = {f: 0 for f in BOOSTS}
        for i, d in enumerate(self.docs):
            fl = _fields(d)
            self.lens.append({f: len(v) for f, v in fl.items()})
            for f, toks in fl.items():
                totals[f] += len(toks)
                for t in toks:
                    self.postings.setdefault(t, {}).setdefault(i, {}).setdefault(f, 0)
                    self.postings[t][i][f] += 1
        n = max(1, len(self.docs))
        self.avg = {f: (totals[f] / n) or 1.0 for f in BOOSTS}
        self.aliases = self._alias_map(corpus)

    @staticmethod
    def _alias_map(corpus: Corpus) -> dict[tuple[str, ...], list[str]]:
        out: dict[tuple[str, ...], list[str]] = {}
        for slug, t in corpus.topics.items():
            target = tokenize(slug.replace("-", " ")) + tokenize(t.get("name") or "")
            for a in [*(t.get("aliases") or []), t.get("name") or ""]:
                key = tuple(tokenize(a, keep_stop=True)) if isinstance(a, str) else ()
                if key:
                    out[key] = sorted(set(target))
        return out

    def expand(self, query: str) -> list[str]:
        raw = tokenize(query, keep_stop=True)
        toks = tokenize(query)
        extra: list[str] = []
        for key, target in self.aliases.items():
            n = len(key)
            if any(tuple(raw[i:i + n]) == key for i in range(len(raw) - n + 1)):
                extra += target
        return toks + [t for t in extra if t not in toks]

    def _idf(self, t: str) -> float:
        df = len(self.postings.get(t, {}))
        n = len(self.docs)
        return math.log(1 + (n - df + 0.5) / (df + 0.5))

    def score_all(self, query: str, kinds: set[str] | None = None) -> dict[int, float]:
        scores: dict[int, float] = {}
        for t in self.expand(query):
            idf = self._idf(t)
            for i, tfs in self.postings.get(t, {}).items():
                if kinds and self.docs[i].kind not in kinds:
                    continue
                s = 0.0
                for f, tf in tfs.items():
                    norm = 1 - B + B * self.lens[i][f] / self.avg[f]
                    s += BOOSTS[f] * tf * (K1 + 1) / (tf + K1 * norm)
                scores[i] = scores.get(i, 0.0) + idf * s
        # exact ids first: Title_ID and call-number prefixes
        for m in _TID.findall(query or ""):
            tid = m.upper()
            for i, d in enumerate(self.docs):
                if d.kind == "title" and d.title_id == tid and (not kinds or d.kind in kinds):
                    scores[i] = scores.get(i, 0.0) + 1000.0
        for m in _CALLNO.findall(query or ""):
            for i, d in enumerate(self.docs):
                row = self.corpus.titles.get(d.title_id or "")
                if d.kind == "title" and row and (row.call_no or "").startswith(m) and (not kinds or d.kind in kinds):
                    scores[i] = scores.get(i, 0.0) + 500.0
        return scores

    def search(self, query: str, k: int = 8, kinds: set[str] | None = None) -> list[Hit]:
        ranked = sorted(self.score_all(query, kinds).items(), key=lambda kv: (-kv[1], self.docs[kv[0]].id))
        return cap_per_title([Hit(self.docs[i], s) for i, s in ranked if s > 0], k)


def cap_per_title(hits: list[Hit], k: int) -> list[Hit]:
    out: list[Hit] = []
    per: dict[str, int] = {}
    for h in hits:
        tid = h.doc.title_id
        if tid:
            if per.get(tid, 0) >= PER_TITLE:
                continue
            per[tid] = per.get(tid, 0) + 1
        out.append(h)
        if len(out) >= k:
            break
    return out


def _cos(a: list[float], b: list[float]) -> float:
    na, nb = math.sqrt(sum(x * x for x in a)), math.sqrt(sum(x * x for x in b))
    return sum(x * y for x, y in zip(a, b)) / (na * nb) if na and nb else 0.0


class HybridRetriever:
    """BM25 + vector similarity fused with reciprocal rank fusion (k=60). Only built when explicitly enabled."""

    def __init__(self, bm25: Bm25Retriever, port: EmbeddingPort, doc_vectors: list[list[float]] | None = None) -> None:
        self.bm25, self.port = bm25, port
        self.vectors = doc_vectors if doc_vectors is not None else port.embed([d.text for d in bm25.docs])

    def search(self, query: str, k: int = 8, kinds: set[str] | None = None) -> list[Hit]:
        docs = self.bm25.docs
        lex = sorted(self.bm25.score_all(query, kinds).items(), key=lambda kv: -kv[1])[:50]
        qv = self.port.embed([query])[0]
        vec = sorted(((i, _cos(qv, v)) for i, v in enumerate(self.vectors) if not kinds or docs[i].kind in kinds),
                     key=lambda kv: -kv[1])
        vec = [(i, s) for i, s in vec if s > 0][:50]
        fused: dict[int, float] = {}
        for ranking in (lex, vec):
            for rank, (i, _) in enumerate(ranking):
                fused[i] = fused.get(i, 0.0) + 1.0 / (RRF_K + rank + 1)
        ranked = sorted(fused.items(), key=lambda kv: (-kv[1], docs[kv[0]].id))
        return cap_per_title([Hit(docs[i], s) for i, s in ranked], k)


def make_retriever(corpus: Corpus, env: Mapping[str, str] | None = None, port: EmbeddingPort | None = None) -> Retriever:
    env = os.environ if env is None else env
    bm25 = Bm25Retriever(corpus)
    if env.get("ASSISTANT_EMBEDDINGS") == "1" and port is not None:
        return HybridRetriever(bm25, port)
    return bm25
