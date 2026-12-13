"""ModelPort and the baseline LocalModel (pure-Python intent classifier over delexicalised text)."""
from __future__ import annotations

import time
from dataclasses import dataclass, field
from typing import Protocol

from .classifier import SoftmaxLR
from .corpus import Corpus
from .intents import INTENTS
from .lexicon import Lexicon, Slots
from .synth import generate


@dataclass
class Context:
    title_id: str | None = None
    topic: str | None = None
    roadmap_id: str | None = None
    intent: str | None = None


@dataclass
class Understanding:
    intent: str
    p: float
    margin: float
    slots: Slots
    ranked: list[tuple[str, float]] = field(default_factory=list)
    query: str = ""


class IntentScorer(Protocol):
    def predict(self, text: str) -> list[tuple[str, float]]: ...


class ModelPort(Protocol):
    name: str

    def understand(self, q: str, ctx: Context, lexicon: Lexicon) -> Understanding: ...


class LocalModel:
    """Intent scorer + gazetteer slots. `scorer` is the baseline LR or the fine-tuned head (same interface)."""

    def __init__(self, scorer: IntentScorer, name: str = "local-1") -> None:
        self.scorer, self.name = scorer, name

    def understand(self, q: str, ctx: Context, lexicon: Lexicon) -> Understanding:
        slots = lexicon.extract(q)
        ranked = self.scorer.predict(slots.masked)
        p, margin = ranked[0][1], ranked[0][1] - (ranked[1][1] if len(ranked) > 1 else 0.0)
        return Understanding(ranked[0][0], p, margin, slots, ranked[:3], q)


def train_baseline(corpus: Corpus, lexicon: Lexicon, exclude: frozenset[str] = frozenset()) -> tuple[SoftmaxLR, dict]:
    t0 = time.perf_counter()
    rows = generate(corpus, lexicon, exclude)
    clf = SoftmaxLR(INTENTS).fit(rows)
    hits = sum(1 for t, y in rows if clf.predict(t)[0][0] == y)
    return clf, {"rows": len(rows), "trainAcc": round(hits / max(1, len(rows)), 4), "trainMs": int((time.perf_counter() - t0) * 1000),
                 "weightsHash": clf.weights_hash()}
