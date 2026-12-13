"""Process-wide assistant index over the published packs.

The manifest is checked at most once per `ttl_s` (60 s) per instance. The index is rebuilt only when the version of a
relevant pack changes, so a CMS publish reaches the assistant within about a minute with no separate pipeline.
"""
from __future__ import annotations

import gzip
import json
import logging
import threading
import time
from dataclasses import dataclass, field
from typing import Callable, Protocol

from .corpus import Corpus, Doc, build_corpus
from .lexicon import Lexicon
from .model import LocalModel, ModelPort, train_baseline
from .retrieve import Retriever, make_retriever

log = logging.getLogger("assistant")
NAMES = ("catalog", "content", "chapters", "topics", "hub", "reels", "roadmaps")
MAX_WEEKLY = 8  # newest issues only


def relevant(name: str) -> bool:
    return name in NAMES or (name.startswith("weekly-") and len(name) > 7)


class PackReader(Protocol):
    def signature(self) -> tuple[tuple[str, int], ...]: ...
    def read(self, name: str, v: int) -> dict: ...


def _signature(manifest: dict) -> tuple[tuple[str, int], ...]:
    packs = (manifest or {}).get("packs") or {}
    names = sorted(n for n in packs if relevant(n) and isinstance(packs[n], dict))
    weekly = [n for n in names if n.startswith("weekly-")][-MAX_WEEKLY:]
    keep = [n for n in names if not n.startswith("weekly-")] + weekly
    return tuple(sorted((n, int(packs[n].get("v", 0))) for n in keep))


class StorePackReader:
    """Manifest from `meta/manifest`, pack bytes from the pack storage (gzipped JSON)."""

    def __init__(self, store, storage) -> None:
        self.store, self.storage = store, storage

    def signature(self):
        return _signature(self.store.get("meta", "manifest") or {})

    def read(self, name, v):
        raw = self.storage.read(name, v)
        try:
            raw = gzip.decompress(raw)
        except OSError:
            pass  # already inflated (some storage clients undo Content-Encoding: gzip)
        return json.loads(raw.decode("utf-8"))


class DictPackReader:
    """Packs held in memory (tests and the golden eval)."""

    def __init__(self, packs: dict[str, dict]) -> None:
        self.packs = dict(packs)
        self.versions = {n: 1 for n in packs}
        self.manifest_reads = 0
        self.broken: set[str] = set()

    def publish(self, name: str, pack: dict) -> None:
        self.packs[name] = pack
        self.versions[name] = self.versions.get(name, 0) + 1

    def signature(self):
        self.manifest_reads += 1
        return _signature({"packs": {n: {"v": v} for n, v in self.versions.items()}})

    def read(self, name, v):
        if name in self.broken:
            raise RuntimeError("unreadable")
        return self.packs[name]


@dataclass
class AssistantIndex:
    corpus: Corpus
    retriever: Retriever
    signature: tuple = ()
    skipped: list[str] = field(default_factory=list)
    lexicon: Lexicon | None = None
    model: ModelPort | None = None
    train_stats: dict = field(default_factory=dict)
    title_docs: dict[str, list[Doc]] = field(default_factory=dict)
    post_docs: dict[str, list[Doc]] = field(default_factory=dict)
    doc_by_id: dict[str, Doc] = field(default_factory=dict)
    dense: dict = field(default_factory=dict)


def build_index(reader: PackReader, sig: tuple, exclude: frozenset[str] = frozenset(), neural=None) -> AssistantIndex:
    """`neural`: optional factory (corpus, lexicon, bm25) -> (model, retriever, stats) for the fine-tuned path.
    Any failure there falls back to BM25 plus the pure-Python baseline."""
    packs: dict[str, dict] = {}
    skipped: list[str] = []
    for name, v in sig:
        try:
            packs[name] = reader.read(name, v)
        except Exception as exc:  # noqa: BLE001 - one unreadable pack must not take the assistant down
            skipped.append(name)
            log.warning("assistant pack skipped name=%s error=%s", name, type(exc).__name__)
    corpus = build_corpus(packs)
    retriever = make_retriever(corpus)
    lex = Lexicon(corpus)
    model, stats = None, {}
    if neural is not None:
        try:
            model, retriever, stats = neural(corpus, lex, retriever)
        except Exception as exc:  # noqa: BLE001 - missing or broken weights must never take the assistant down
            log.warning("assistant neural path unavailable error=%s", type(exc).__name__)
            model, stats = None, {"neuralError": type(exc).__name__}
    if model is None:
        clf, base = train_baseline(corpus, lex, exclude)
        model, stats = LocalModel(clf), {**stats, **base, "model": "local-1"}
    ix = AssistantIndex(corpus, retriever, sig, skipped, lex, model, stats)
    for d in corpus.docs:
        ix.doc_by_id[d.id] = d
        if d.title_id:
            ix.title_docs.setdefault(d.title_id, []).append(d)
        if d.kind == "post":
            ix.post_docs.setdefault(d.meta.get("post"), []).append(d)
    return ix


class IndexHolder:
    def __init__(self, reader: PackReader, ttl_s: float = 60.0, clock: Callable[[], float] = time.monotonic,
                 exclude: frozenset[str] = frozenset(), neural=None) -> None:
        self.reader, self.ttl, self.clock = reader, ttl_s, clock
        self.exclude, self.neural = exclude, neural
        self._index: AssistantIndex | None = None
        self._checked = -1e18
        self._lock = threading.Lock()
        self._builds = 0
        self._build_ms = 0

    def invalidate(self) -> None:
        with self._lock:
            self._checked = -1e18

    def get(self) -> AssistantIndex:
        with self._lock:
            now = self.clock()
            if self._index is not None and now - self._checked < self.ttl:
                return self._index
            sig = self.reader.signature()
            self._checked = now
            if self._index is None or sig != self._index.signature:
                t0 = time.perf_counter()
                self._index = build_index(self.reader, sig, self.exclude, self.neural)
                self._builds += 1
                self._build_ms = int((time.perf_counter() - t0) * 1000)
                log.info("assistant index built docs=%d ms=%d", len(self._index.corpus.docs), self._build_ms)
            return self._index

    def stats(self) -> dict:
        idx = self._index
        return {"builds": self._builds, "buildMs": self._build_ms, "docs": len(idx.corpus.docs) if idx else 0,
                "titles": len(idx.corpus.titles) if idx else 0,
                "packs": [f"{n} v{v}" for n, v in idx.signature] if idx else [], "skipped": idx.skipped if idx else [],
                "model": getattr(idx.model, "name", None) if idx else None, "train": idx.train_stats if idx else {}}
