import pytest

from app.packs import search_kinds as sk
from app.packs.kinds import v7
from app.packs.search_kinds import build_search_docs, register_kind, reset_kinds


class Src:
    def __init__(self, rows):
        self.rows = rows

    def pack(self, name):
        return self.rows if name == "reels" else None


@pytest.fixture(autouse=True)
def only_v7():
    reset_kinds()
    for k in v7.KINDS:
        register_kind(k)
    sk._LOADED = True  # do not load the other lanes
    yield
    reset_kinds()


def test_reels_become_search_docs():
    rows = [
        {"id": "r1", "type": "quiz", "headline": "Secret in public?", "front": "How?", "back": "Diffie-Hellman", "topics": ["cryptography"], "titleId": "T0859"},
        {"id": "r2", "type": "concept", "headline": "ACID", "bullets": ["Atomic", "Durable"], "topics": ["databases"]},
    ]
    docs, problems = build_search_docs(Src(rows))
    assert problems == []
    assert [d["kind"] for d in docs] == ["reel", "reel"]
    assert docs[0]["titleId"] == "T0859" and "Diffie-Hellman" in docs[0]["text"]
    assert "titleId" not in docs[1] and "Durable" in docs[1]["text"] and docs[1]["topics"] == ["databases"]


def test_missing_pack_and_bad_rows_are_skipped():
    assert build_search_docs(Src(None)) == ([], [])
    docs, problems = build_search_docs(Src([{"id": 3}, {"headline": "x"}, "junk"]))
    assert docs == [] and problems == []


def test_text_is_capped():
    docs, problems = build_search_docs(Src([{"id": "r", "headline": "h", "body": "x" * 9000, "topics": []}]))
    assert problems == [] and len(docs[0]["text"]) <= sk.MAX_TEXT
