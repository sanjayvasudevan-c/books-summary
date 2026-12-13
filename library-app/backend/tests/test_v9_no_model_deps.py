"""The model extras (numpy, onnxruntime, tokenizers: requirements-model.txt) are optional: without them the assistant
runs the BM25 + intent-classifier baseline and nothing else breaks."""
import importlib
import sys

import pytest

from app.assistant.index import DictPackReader, IndexHolder
from app.assistant.service import Assistant
from tests.v9_fixtures import packs

EXTRAS = ("numpy", "onnxruntime", "tokenizers")


@pytest.fixture
def no_extras(monkeypatch):
    """`sys.modules[name] = None` makes `import name` raise ImportError, as on an image without the extras."""
    for name in EXTRAS:
        monkeypatch.setitem(sys.modules, name, None)
    monkeypatch.delitem(sys.modules, "app.assistant.neural", raising=False)
    monkeypatch.delitem(sys.modules, "app.assistant.deps", raising=False)
    yield
    sys.modules.pop("app.assistant.neural", None)  # monkeypatch restores the originals; drop the numpy-less copy
    sys.modules.pop("app.assistant.deps", None)


@pytest.mark.parametrize("env", [{}, {"ASSISTANT_NEURAL": "stub"}, {"ASSISTANT_NEURAL": "auto"}])
def test_neural_module_imports_and_offers_no_factory_without_numpy(no_extras, env):
    neural = importlib.import_module("app.assistant.neural")
    assert neural.np is None and neural.neural_factory(env) is None


def test_deps_survives_a_failing_neural_import(no_extras, monkeypatch):
    monkeypatch.setitem(sys.modules, "app.assistant.neural", None)  # even the module itself cannot import
    deps = importlib.import_module("app.assistant.deps")
    assert deps.load_neural_factory({"ASSISTANT_NEURAL": "stub"}) is None


def test_baseline_bm25_and_intent_classifier_answer_without_the_extras(no_extras):
    deps = importlib.import_module("app.assistant.deps")
    h = IndexHolder(DictPackReader(packs()), neural=deps.load_neural_factory({"ASSISTANT_NEURAL": "stub"}))
    r = Assistant(h).ask("u", "is Operating System Concepts available", None, now=1.0)
    assert r["model"] == "local-1" and r["intent"] == "availability" and r["guardDrops"] == 0
    assert "neuralError" not in h.get().train_stats
    assert type(h.get().retriever).__name__ == "Bm25Retriever"
