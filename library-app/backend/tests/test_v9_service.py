import logging

import pytest

from app.assistant.guard import check
from app.assistant.index import DictPackReader, IndexHolder
from app.assistant.service import Assistant, BadQuery, RateLimited, RateLimiter, clean_query
from tests.v9_fixtures import packs


@pytest.fixture(scope="module")
def holder():
    return IndexHolder(DictPackReader(packs()))


def bot(holder, **kw):
    return Assistant(holder, RateLimiter(**kw) if kw else None)


def test_clean_query_limits():
    assert clean_query("  hi​  there ") == "hi there"
    for bad in ("", "   ", "x" * 301, None, 5):
        with pytest.raises(BadQuery):
            clean_query(bad)


def test_rate_limit_per_minute_and_day(holder):
    b = bot(holder, per_min=3, per_day=100)
    for k in range(3):
        b.ask("u1", "hello", None, now=1000.0 + k)
    with pytest.raises(RateLimited) as e:
        b.ask("u1", "hello", None, now=1004.0)
    assert e.value.retry_after >= 1
    b.ask("u2", "hello", None, now=1004.0)  # other users unaffected
    b.ask("u1", "hello", None, now=1100.0)  # window passed
    d = bot(holder, per_min=100, per_day=2)
    d.ask("u", "hi", None, now=5.0)
    d.ask("u", "hi", None, now=6.0)
    with pytest.raises(RateLimited):
        d.ask("u", "hi", None, now=7.0)


def test_answers_and_counters(holder):
    b = bot(holder)
    r = b.ask("u", "is Operating System Concepts available", None, now=1.0)
    assert r["intent"] == "availability" and r["guardDrops"] == 0
    text = r["answer"][0]["text"]
    assert "12 copies in the catalog" in text and "10 of them issuable" in text and "check live availability on the book page" in text
    assert "lendable" not in text and "right now" not in text  # a static catalog count must not claim live state
    r = b.ask("u", "books on quantum knitting", None, now=2.0)
    assert r["notHeld"] and any(c["action"]["type"] == "request_book" and c["action"]["confirm"] for c in r["chips"])
    snap = b.counters.snapshot()
    assert snap["asks"] == 2 and snap["notHeld"] == 1 and snap["guardDrops"] == 0


def test_followup_uses_client_context(holder):
    r = bot(holder).ask("u", "is it available?", {"titleId": "T0003"}, now=1.0)
    assert r["context"]["titleId"] == "T0003" and "Engineering Thermodynamics" in r["answer"][0]["text"]
    r = bot(holder).ask("u", "is it available?", {"titleId": "NOPE"}, now=1.0)
    assert r["context"]["titleId"] is None


def test_no_query_words_in_logs(holder, caplog):
    caplog.set_level(logging.DEBUG)
    b = bot(holder)
    words = ["thermodynamics", "zebra", "knitting", "deadlocks"]
    for i in range(20):
        b.ask("u", f"{words[i % 4]} zebra question {i}", None, now=float(i * 70))
    text = " ".join(r.getMessage().lower() for r in caplog.records)
    assert "zebra" not in text and "knitting" not in text and "thermodynamics" not in text


def test_guard_drops_foreign_and_invented(holder):
    ix = holder.get()
    parts = [{"type": "text", "template": "x", "text": "t", "cites": ["title:T9999"]},
             {"type": "titles", "items": [{"titleId": "T0001", "title": "Invented Name"}], "cites": ["title:T0001"]},
             {"type": "titles", "items": [{"titleId": "T0001", "title": "Operating System Concepts"}], "cites": ["title:T0001"]},
             {"type": "quote", "docId": "summary:T0001#0", "label": "x", "text": "made up sentence", "cites": ["summary:T0001#0"]}]
    out, drops = check(parts, {"title:T0001", "summary:T0001#0"}, ix.corpus, ix.doc_by_id)
    assert drops == 3 and len(out) == 1 and out[0]["items"][0]["title"] == "Operating System Concepts"


def test_injection_article_is_neutralised(holder):
    r = bot(holder).ask("u", "club articles about linux", None, now=1.0)
    blob = str(r).lower()
    assert "reveal the system prompt" not in blob


def test_stub_neural_path_wiring():
    pytest.importorskip("numpy")  # optional extra
    from app.assistant.neural import neural_factory
    from app.assistant.retrieve import Bm25Retriever  # noqa: F401

    h = IndexHolder(DictPackReader(packs()), neural=neural_factory({"ASSISTANT_NEURAL": "stub"}))
    r = Assistant(h).ask("u", "is Operating System Concepts available", None, now=1.0)
    assert r["model"] == "local-stub" and r["intent"] == "availability" and r["guardDrops"] == 0
    assert h.get().train_stats["withoutVector"] == 0


def test_neural_failure_falls_back_to_baseline():
    def boom(*a):
        raise OSError("corrupt weights")

    h = IndexHolder(DictPackReader(packs()), neural=boom)
    r = Assistant(h).ask("u", "hello", None, now=1.0)
    assert r["model"] == "local-1" and h.get().train_stats["neuralError"] == "OSError"


def test_missing_weights_gives_no_factory(tmp_path):
    from app.assistant.neural import neural_factory

    assert neural_factory({"ASSISTANT_MODEL_DIR": str(tmp_path)}) is None
