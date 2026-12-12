import pytest

from app.cms.importers import TooManyRows, coerce_row, import_items, parse_rows_csv
from app.cms.service import CmsService
from app.cms.store import MemoryStore
from app.packs.publisher import MemoryPackStorage, Publisher

NOW = "2026-12-12T00:00:00Z"


def mk(now=NOW, titles=("T1", "T2")):
    store, st = MemoryStore(), MemoryPackStorage()
    svc = CmsService(store, Publisher(store, st), lambda: set(titles), lambda: now)
    return svc, store, st


def topic(slug, **kw):
    return {"slug": slug, "name": slug.title(), **kw}


def test_rows_import_is_idempotent_and_writes_nothing_the_second_time():
    svc, store, st = mk()
    rows = [topic("linux", aliases=["gnu"]), topic("networking")]
    r1 = import_items(svc, "topic", rows, mode="draft", actor="a")
    assert sorted(r1.created) == ["linux", "networking"] and store.get("topics", "linux")["status"] == "draft"
    writes = store.writes
    r2 = import_items(svc, "topic", rows, mode="draft", actor="a")
    assert sorted(r2.unchanged) == ["linux", "networking"] and not r2.created and store.writes == writes


def test_reimport_updates_changed_rows_but_never_overwrites_an_admin_edit():
    svc, store, _ = mk()
    import_items(svc, "topic", [topic("linux"), topic("os")], mode="draft", actor="a")
    store.set("topics", "os", {**store.get("topics", "os"), "name": "Edited", "updatedAt": "2026-12-13T00:00:00Z"})  # admin edit after import
    r = import_items(svc, "topic", [topic("linux", name="Linux v2"), topic("os", name="From file")], mode="draft", actor="a")
    assert r.updated == ["linux"] and r.skipped == [{"key": "os", "reason": "admin_edited"}]
    assert store.get("topics", "os")["name"] == "Edited" and store.get("topics", "linux")["name"] == "Linux v2"


def test_docs_created_in_the_admin_ui_are_not_overwritten_either():
    svc, store, _ = mk()
    store.set("topics", "linux", {"slug": "linux", "name": "Mine", "status": "draft", "version": 0})
    r = import_items(svc, "topic", [topic("linux", name="File")], mode="draft", actor="a")
    assert r.skipped[0]["reason"] == "admin_edited" and store.get("topics", "linux")["name"] == "Mine"


def test_duplicate_key_in_one_file_rejects_later_row_and_valid_rows_still_written():
    svc, store, _ = mk()
    rows = [topic("a"), topic("a", name="dup"), topic("Bad Slug"), "not a dict", {"name": "no slug"}, topic("b")]
    r = import_items(svc, "topic", rows, mode="draft", actor="a")
    assert sorted(r.created) == ["a", "b"]
    by_row = {x["row"]: x["issues"] for x in r.rejected}
    assert by_row[1] == [["slug", "duplicate"]] and by_row[2] == [["slug", "bad_slug"]] and by_row[3] == [["", "bad_type"]] and by_row[4] == [["slug", "required"]]
    assert store.get("topics", "a")["name"] == "A"


def test_over_the_row_cap_raises():
    svc, _, _ = mk()
    with pytest.raises(TooManyRows):
        import_items(svc, "topic", [topic(f"t{i}") for i in range(5)], mode="draft", actor="a", max_rows=4)


def test_csv_bom_crlf_blank_lines_and_coercion():
    text = "﻿slug,name,aliases,ddcPrefixes\r\nlinux,Linux,gnu|unix,005.43\r\n\r\n,,,\r\nos,OS,,\r\n"
    rows = parse_rows_csv(text)
    assert rows == [{"slug": "linux", "name": "Linux", "aliases": "gnu|unix", "ddcPrefixes": "005.43"}, {"slug": "os", "name": "OS", "aliases": "", "ddcPrefixes": ""}]
    assert coerce_row("topic", rows[0]) == {"slug": "linux", "name": "Linux", "aliases": ["gnu", "unix"], "ddcPrefixes": ["005.43"]}
    assert coerce_row("club", {"order": "3", "links": '[{"label":"a","url":"https://x.y"}]'}) == {"order": 3, "links": [{"label": "a", "url": "https://x.y"}]}


def test_publish_mode_publishes_valid_rows_with_one_pack_rebuild_and_derives_post_ids():
    svc, store, st = mk()
    import_items(svc, "club", [{"slug": "tech", "name": "Tech", "description": "d"}], mode="publish", actor="a")
    import_items(svc, "topic", [topic("linux")], mode="publish", actor="a")
    posts = [{"clubId": "tech", "title": f"Post {i}", "excerpt": "e", "body": "b", "topics": ["linux"]} for i in range(3)]
    r = import_items(svc, "article", posts, mode="publish", actor="a")
    assert sorted(r.published) == ["tech-post-0", "tech-post-1", "tech-post-2"]
    assert store.get("posts", "tech-post-0")["status"] == "published"
    hub = [c for c in st.calls if c[1] == "hub"]
    assert len(hub) == 2  # one rebuild for the club import, one for the 3 articles (not one per post)


def test_publish_failures_are_reported_not_raised():
    svc, store, _ = mk()
    import_items(svc, "club", [{"slug": "tech", "name": "T", "description": "d"}], mode="draft", actor="a")  # club stays draft
    import_items(svc, "topic", [topic("linux")], mode="draft", actor="a")
    r = import_items(svc, "article", [{"clubId": "tech", "title": "P", "excerpt": "e", "body": "b", "topics": ["linux"]}], mode="publish", actor="a")
    assert r.published == [] and r.publish_failed[0]["issues"] == [["clubId", "club_not_published"]]
    assert store.get("posts", "tech-p")["status"] == "draft"


def test_mock_flag_is_kept():
    svc, store, _ = mk()
    import_items(svc, "topic", [topic("linux", isMock=True)], mode="draft", actor="a")
    assert store.get("topics", "linux")["isMock"] is True
