import time

from app.assistant import golden
from app.assistant.classifier import SoftmaxLR
from app.assistant.corpus import build_corpus
from app.assistant.intents import INTENTS, MASK, load_seed
from app.assistant.lexicon import Lexicon
from app.assistant.synth import generate, norm
from tests.v9_fixtures import packs

C = build_corpus(packs())
LEX = Lexicon(C)


def test_every_intent_has_seeds_and_valid_placeholders():
    seeds = load_seed()
    for i in INTENTS:
        assert sum(1 for k, _ in seeds if k == i) >= 25, i
    import re
    for _, t in seeds:
        for ph in re.findall(r"\{(\w+)\}", t):
            assert ph in {"title", "topic", "roadmap", "stage", "club", "week", "tid", "callno", "n"}, t


def test_synth_deterministic_capped_and_excludes_golden():
    ex = golden.exclusion_set()
    a, b = generate(C, LEX, ex), generate(C, LEX, ex)
    assert a == b and len(a) <= 3000
    assert {norm(t) for t, _ in a}.isdisjoint(ex)
    assert any(any(m in t for m in MASK.values()) for t, _ in a)  # delexicalised rows exist


def test_classifier_toy_and_deterministic():
    rows = [("where is the book", "locate"), ("where can i find it", "locate"), ("is it available", "availability"),
            ("any copy available", "availability")] * 5
    m1, m2 = SoftmaxLR(["locate", "availability"]).fit(rows), SoftmaxLR(["locate", "availability"]).fit(rows)
    assert all(m1.predict(t)[0][0] == y for t, y in rows)
    assert m1.weights_hash() == m2.weights_hash()


def test_training_time_budget():
    rows = generate(C, LEX)
    t0 = time.perf_counter()
    SoftmaxLR(INTENTS).fit(rows)
    assert time.perf_counter() - t0 < 3.0
