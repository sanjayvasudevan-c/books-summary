from app.assistant.corpus import build_corpus
from app.assistant.retrieve import Bm25Retriever, HybridRetriever, make_retriever
from tests.v9_fixtures import packs


def _r():
    return Bm25Retriever(build_corpus(packs()))


def test_title_query_ranks_title_first():
    hits = _r().search("operating system concepts")
    assert hits[0].doc.title_id == "T0001"


def test_topic_query_finds_summary_text():
    ids = [h.doc.title_id for h in _r().search("hashing and heaps")]
    assert ids[0] == "T0002"


def test_alias_expansion():
    ids = {h.doc.title_id for h in _r().search("books on os", kinds={"title", "summary"})}
    assert {"T0001", "T0004"} <= ids


def test_per_title_cap():
    hits = _r().search("operating system processes threads deadlocks memory", k=20)
    per = {}
    for h in hits:
        if h.doc.title_id:
            per[h.doc.title_id] = per.get(h.doc.title_id, 0) + 1
    assert max(per.values()) <= 3


def test_exact_id_and_call_number():
    r = _r()
    assert r.search("tell me about T0003")[0].doc.id == "title:T0003"
    assert r.search("what is at 005.73")[0].doc.title_id == "T0002"


def test_kinds_filter_and_empty_query():
    r = _r()
    assert all(h.doc.kind == "stage" for h in r.search("data structures", kinds={"stage"}))
    assert r.search("   ") == [] and r.search("the of and") == []


def test_unknown_words_return_nothing():
    assert _r().search("zxqv blorf") == []


class FakePort:
    def embed(self, texts):
        # one dimension per keyword: deterministic "vectors"
        keys = ["thermo", "entropy", "linux", "kernel"]
        return [[float(k in t.lower()) for k in keys] for t in texts]


def test_hybrid_is_off_by_default_and_fuses_with_rrf():
    corpus = build_corpus(packs())
    assert isinstance(make_retriever(corpus, env={}), Bm25Retriever)
    assert isinstance(make_retriever(corpus, env={"ASSISTANT_EMBEDDINGS": "1"}), Bm25Retriever)  # no port given
    h = make_retriever(corpus, env={"ASSISTANT_EMBEDDINGS": "1"}, port=FakePort())
    assert isinstance(h, HybridRetriever)
    hits = h.search("entropy")
    assert hits and hits[0].doc.title_id == "T0003"
