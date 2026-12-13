import pytest

from app.packs.search_kinds import build_search_docs, reset_kinds


@pytest.fixture(autouse=True)
def clean():
    reset_kinds()
    yield
    reset_kinds()


def test_v6_kinds_post_and_weekly():
    hub = [
        {"kind": "club", "id": "c1", "name": "Tech"},
        {"kind": "article", "id": "a1", "clubId": "c1", "title": "Git", "topics": ["version-control-git"], "linkedTitleIds": ["T1"],
         "body": "# One\n" + "word " * 250 + "\n# Two\nshort **bold** [link](https://example.org/x)\n```\ncode\n```"},
        {"kind": "podcast", "id": "p1", "clubId": "c1", "title": "Ep", "excerpt": "ex", "showNotes": "# N\nnotes here", "topics": []},
        {"kind": "event", "id": "e1", "clubId": "c1", "title": "Lab", "excerpt": "x", "venue": "Hall", "eventAt": "2027-03-11T10:00:00Z", "topics": []},
    ]
    weekly = [{"week": "2026-W50", "items": [{"title": "I", "note": "n", "source": "s", "topics": ["a"], "linkedTitleIds": ["T9"]}]}]

    class S:
        def pack(self, name):
            return {"hub": hub, "weekly": weekly}.get(name)

    docs, problems = build_search_docs(S())
    assert problems == []
    by = {d["id"]: d for d in docs}
    assert {d["kind"] for d in docs} == {"post", "weekly"}
    assert "article:a1#0" in by and "article:a1#1" in by and "article:a1#2" in by  # 250 words in section One -> two chunks, plus Two
    assert by["article:a1#0"]["titleId"] == "T1" and by["article:a1#0"]["parent"] == "c1"
    assert "podcast:p1" in by and "event:e1" in by and "2026-W50#0" in by and by["2026-W50#0"]["titleId"] == "T9"
    assert "example.org" not in by["article:a1#2"]["text"] and "code" not in by["article:a1#2"]["text"]
    reset_kinds()
