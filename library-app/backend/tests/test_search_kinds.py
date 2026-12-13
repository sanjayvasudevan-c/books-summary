import pytest

from app.packs import search_kinds as sk
from app.packs.search_kinds import SearchKindDef, all_kinds, build_search_docs, register_kind, reset_kinds, validate_doc


class Src:
    def __init__(self, packs=None):
        self.packs = packs or {}

    def pack(self, name):
        return self.packs.get(name)


def doc(i, **kw):
    return {"id": i, "title": f"T {i}", "text": "body", "topics": ["linux"], **kw}


@pytest.fixture(autouse=True)
def clean():
    reset_kinds()
    yield
    reset_kinds()


def dummy(rows=None, order=99, kind="dummy"):
    return SearchKindDef(kind, "Dummy", order, lambda src: rows if rows is not None else [doc("a"), doc("b", titleId="T1326")])


def test_register_sorted_and_builds_stamped_docs():
    register_kind(dummy())
    register_kind(dummy(kind="alpha", order=5))
    assert [k.kind for k in all_kinds() if k.kind in ("alpha", "dummy")] == ["alpha", "dummy"]  # lane kinds may sit in between
    docs, problems = build_search_docs(Src())
    assert problems == [] and {"alpha", "dummy"} <= {d["kind"] for d in docs} and len([d for d in docs if d["kind"] in ("alpha", "dummy")]) == 4


def test_duplicate_and_bad_kind_raise():
    register_kind(dummy())
    with pytest.raises(ValueError, match="already registered"):
        register_kind(dummy())
    with pytest.raises(ValueError, match="invalid"):
        register_kind(dummy(kind="Bad Kind"))


def test_invalid_docs_are_dropped_and_reported():
    rows = [doc("ok"), {"id": "x", "title": "", "text": "t", "topics": []}, doc("long", text="x" * 4001),
            doc("t", topics="linux"), doc("ok")]
    register_kind(dummy(rows))
    docs, problems = build_search_docs(Src())
    assert [d["id"] for d in docs] == ["ok"]
    assert len(problems) == 4 and any("duplicate id" in p for p in problems) and any("longer than" in p for p in problems)


def test_a_failing_builder_is_isolated():
    def boom(src):
        raise RuntimeError("x")
    register_kind(SearchKindDef("bad", "Bad", 1, boom))
    register_kind(dummy())
    docs, problems = build_search_docs(Src())
    assert len(docs) == 2 and problems == ["bad: builder failed (RuntimeError)"]


def test_builder_reads_the_pack_source():
    register_kind(SearchKindDef("hubby", "Hub", 3, lambda s: [doc(r["id"]) for r in (s.pack("hub") or [])]))
    docs, _ = build_search_docs(Src({"hub": [{"id": "p1"}, {"id": "p2"}]}))
    assert [d["id"] for d in docs] == ["p1", "p2"]
    docs, _ = build_search_docs(Src())
    assert docs == []


def test_lane_stubs_load_and_missing_lane_module_is_ignored():
    all_kinds()  # lane modules that do not exist yet are not an error; lane kinds are tested in their own files
    assert validate_doc("x", doc("a")) == []
    assert "app.packs.kinds.v9" in sk.LANE_MODULES

