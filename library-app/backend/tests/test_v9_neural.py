"""Fine-tuned path plumbing with the deterministic stub encoder; the real-weights test runs only when the model folder exists."""
import pytest

np = pytest.importorskip('numpy')  # optional extra (requirements-model.txt)

from app.assistant.corpus import build_corpus
from app.assistant.neural import DEFAULT_DIR, FILES, StubEncoder, build_neural, doc_matrix, neural_factory
from app.assistant.passages import passage_hash, passage_text
from app.assistant.retrieve import Bm25Retriever
from tests.v9_fixtures import packs

C = build_corpus(packs())


def test_stub_encoder_deterministic_and_normalised():
    e = StubEncoder()
    a, b = e.encode(["operating systems", "operating systems"]), e.encode(["operating systems"])
    assert np.allclose(a[0], a[1]) and np.allclose(a[0], b[0]) and abs(float(np.linalg.norm(a[0])) - 1) < 1e-5


def test_doc_vector_cache_is_keyed_by_id_and_text_hash(tmp_path):
    e, docs = StubEncoder(), C.docs
    texts = [passage_text(d) for d in docs]
    path = tmp_path / "doc_vectors.npz"
    np.savez_compressed(path, ids=np.array([d.id for d in docs]), hashes=np.array([passage_hash(t) for t in texts]),
                        vecs=e.encode(texts).astype(np.float16))
    _, has, st = doc_matrix(docs, e, path, budget=0)
    assert st["cached"] == len(docs) and has.all() and st["embeddedAtBuild"] == 0
    docs[0].title += " edited after the build"
    try:
        _, has, st = doc_matrix(docs, e, path, budget=0)
        assert st["cached"] == len(docs) - 1 and st["withoutVector"] == 1 and not has[0]
        _, has, st = doc_matrix(docs, e, path, budget=5)
        assert has[0] and st["embeddedAtBuild"] == 1
    finally:
        docs[0].title = docs[0].title.replace(" edited after the build", "")


def test_hybrid_retriever_fuses_dense_hits():
    e = StubEncoder()
    model, retr, st = build_neural(e, __import__("app.assistant.neural", fromlist=["x"])._train_stub_head(C, __import__("app.assistant.lexicon", fromlist=["x"]).Lexicon(C), e),
                                   C, Bm25Retriever(C), None, "local-stub")
    hits = retr.search("thermodynamics entropy cycles", k=3)
    assert hits and hits[0].doc.title_id == "T0003" and st["withoutVector"] == 0
    assert all(h.doc.kind == "chapterNote" for h in retr.search("anything", k=5, kinds={"chapterNote"}))


@pytest.mark.skipif(not all((DEFAULT_DIR / f).exists() for f in FILES), reason="model weights not built (backend/models is not committed)")
def test_real_model_loads_and_answers():
    from app.assistant.index import DictPackReader, IndexHolder
    from app.assistant.service import Assistant

    h = IndexHolder(DictPackReader(packs()), neural=neural_factory({}))
    r = Assistant(h).ask("u", "is Operating System Concepts available", None, now=1.0)
    assert r["model"] == "local-ft-1" and r["guardDrops"] == 0
