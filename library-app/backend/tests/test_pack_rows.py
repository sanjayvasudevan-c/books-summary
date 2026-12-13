import random

from app.packs.content import build_pack, chapters_rows, content_rows, reels_rows, roadmaps_rows, topics_rows, weekly_rows
from app.packs.hub import hub_rows


def doc(id, status="published", **kw):
    return {"id": id, "status": status, "version": 3, "updatedBy": "u", "updatedAt": "t", "isMock": False, **kw}


def test_content_rows_only_published_sorted_stripped_and_sample_marked():
    docs = [doc("T2", titleId="T2", summary="b", chapters=["c1"], isMock=True), doc("T1", titleId="T1", summary="a"),
            doc("T3", "draft", titleId="T3", summary="x"), doc("T4", "needs_review", titleId="T4"), doc("T5", "archived", titleId="T5")]
    rows = content_rows(docs)
    assert [r["titleId"] for r in rows] == ["T1", "T2"]
    assert "chapters" not in rows[1] and rows[1]["sample"] is True and "sample" not in rows[0]
    for r in rows:
        assert not ({"status", "version", "updatedBy", "updatedAt", "isMock"} & set(r))
    assert chapters_rows(docs) == [{"titleId": "T2", "chapters": ["c1"]}]


def test_hub_rows_drop_posts_of_unpublished_clubs_and_are_order_independent():
    clubs = [doc("a", slug="a", name="A"), doc("b", "draft", slug="b", name="B")]
    posts = [doc("p1", kind="article", clubId="a", title="x"), doc("p2", kind="podcast", clubId="b", title="y"),
             doc("p3", "draft", kind="event", clubId="a"), doc("p4", kind="event", clubId="a", title="z")]
    r1 = hub_rows(clubs, posts)
    assert [(r["kind"], r["id"]) for r in r1] == [("article", "p1"), ("club", "a"), ("event", "p4")]
    shuffled = posts[:]
    random.Random(1).shuffle(shuffled)
    assert hub_rows(clubs[::-1], shuffled) == r1


def test_other_builders_and_empty_input():
    assert topics_rows([doc("x", slug="b"), doc("y", slug="a")]) == [{"id": "y", "slug": "a"}, {"id": "x", "slug": "b"}]
    assert reels_rows([]) == [] and roadmaps_rows([]) == [] and content_rows([]) == []
    assert [r["slug"] for r in roadmaps_rows([doc("r2", slug="z", order=2), doc("r1", slug="y", order=1)])] == ["y", "z"]
    assert weekly_rows(None) == [] and weekly_rows(doc("w", "draft", week="2026-W50")) == []
    assert weekly_rows(doc("w", week="2026-W50"))[0]["week"] == "2026-W50"
    assert build_pack("hub", []) == {"schema": 1, "kind": "hub", "rows": []}


def test_hub_rows_never_publish_non_https_links():
    clubs = [doc("a", slug="a", name="A", links=[{"label": "ok", "url": "https://example.org/x"}, {"label": "js", "url": "javascript:alert(1)"},
                                                  {"label": "data", "url": "data:text/html,x"}, {"label": "http", "url": "http://example.org"},
                                                  {"label": "bad", "url": 5}, "junk"])]
    posts = [doc("p1", kind="podcast", clubId="a", audioUrl="intent://x#Intent;end", title="y"),
             doc("p2", kind="podcast", clubId="a", audioUrl="https://open.spotify.com/e/1", title="y"),
             doc("p3", kind="event", clubId="a", linkUrl="javascript:alert(1)", title="z"),
             doc("p4", kind="event", clubId="a", title="z")]
    rows = {r["id"]: r for r in hub_rows(clubs, posts)}
    assert rows["a"]["links"] == [{"label": "ok", "url": "https://example.org/x"}]
    assert rows["p1"]["audioUrl"] == "" and rows["p2"]["audioUrl"] == "https://open.spotify.com/e/1"
    assert rows["p3"]["linkUrl"] == "" and "linkUrl" not in rows["p4"]
    assert clubs[0]["links"][1]["url"].startswith("javascript:")  # the source docs are not mutated
