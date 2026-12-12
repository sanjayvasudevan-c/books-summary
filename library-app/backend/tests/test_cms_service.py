import pytest

from app.cms.service import CmsService, ContentInvalid, DocNotFound
from app.cms.store import MemoryStore
from app.packs.publisher import MemoryPackStorage, Publisher

NOW = "2026-12-12T00:00:00Z"
TITLES = {"T1", "T2", "T3"}


def mk(now=NOW):
    store, st = MemoryStore(), MemoryPackStorage()
    pub = Publisher(store, st)
    svc = CmsService(store, pub, lambda: TITLES, lambda: now)
    store.set("topics", "linux", {"slug": "linux", "name": "Linux", "status": "published", "version": 1})
    store.set("clubs", "tech", {"slug": "tech", "name": "Tech", "description": "d", "status": "published", "version": 1})
    return svc, store, st


def article(**kw):
    return {"clubId": "tech", "title": "A", "excerpt": "e", "body": "b", "topics": ["linux"], "kind": "article", "status": "draft", "version": 0, **kw}


def manifest(store):
    return store.get("meta", "manifest")


def test_publish_valid_article_builds_hub_pack_once_and_audits():
    svc, store, st = mk()
    store.set("posts", "p1", article())
    out = svc.publish("article", "p1", "admin1")
    doc = store.get("posts", "p1")
    assert doc["status"] == "published" and doc["version"] == 1 and doc["publishedBy"] == "admin1"
    assert manifest(store)["packs"]["hub"]["v"] == 1 and out.packs[0]["changed"] is True
    assert any(d["action"] == "content.publish" and d["actorUid"] == "admin1" for d in store.data["auditLog"].values())


def test_publish_invalid_changes_nothing():
    svc, store, st = mk()
    store.set("posts", "p1", article(excerpt="x" * 281))
    before = (store.get("posts", "p1"), store.get("meta", "manifest"), len(st.calls), len(store.data.get("auditLog", {})))
    with pytest.raises(ContentInvalid) as e:
        svc.publish("article", "p1", "a")
    assert ("excerpt", "too_long") in e.value.issues
    assert (store.get("posts", "p1"), store.get("meta", "manifest"), len(st.calls), len(store.data.get("auditLog", {}))) == before
    with pytest.raises(DocNotFound):
        svc.publish("article", "ghost", "a")


def test_editing_a_published_doc_does_not_change_the_live_pack_until_republished():
    svc, store, st = mk()
    store.set("posts", "p1", article())
    svc.publish("article", "p1", "a")
    live = manifest(store)["packs"]["hub"]["sha256"]
    store.set("posts", "p1", {**store.get("posts", "p1"), "title": "Edited by client"})  # a client-style draft edit
    assert manifest(store)["packs"]["hub"]["sha256"] == live and len(st.calls) == 1
    svc.publish("article", "p1", "a")
    assert manifest(store)["packs"]["hub"]["v"] == 2 and manifest(store)["packs"]["hub"]["sha256"] != live


def test_unpublish_last_item_leaves_empty_pack():
    svc, store, _ = mk()
    store.set("posts", "p1", article())
    svc.publish("article", "p1", "a")
    svc.unpublish("article", "p1", "a")
    assert store.get("posts", "p1")["status"] == "draft"
    cur = manifest(store)["packs"]["hub"]
    assert cur["v"] == 2 and cur["rows"] == 1  # only the club row remains, the article is gone
    store.set("clubs", "tech", {**store.get("clubs", "tech"), "status": "draft"})
    svc.publisher.publish_pack("hub", __import__("app.packs.rebuild", fromlist=["x"]).build_named_pack("hub", store))
    assert manifest(store)["packs"]["hub"]["rows"] == 0


def test_post_of_unpublished_club_is_refused():
    svc, store, _ = mk()
    store.set("clubs", "tech", {**store.get("clubs", "tech"), "status": "draft"})
    store.set("posts", "p1", article())
    with pytest.raises(ContentInvalid) as e:
        svc.publish("article", "p1", "a")
    assert ("clubId", "club_not_published") in e.value.issues


def test_title_content_publish_sets_has_content_defers_catalog_and_unpublish_clears_it():
    svc, store, _ = mk()
    store.set("titles", "T1", {"id": "T1", "hasContent": False})
    store.set("titleContent", "T1", {"titleId": "T1", "summary": "s", "verification": "verified", "chapters": ["c"], "status": "needs_review", "version": 0})
    out = svc.publish("titleContent", "T1", "a")
    assert store.get("titles", "T1")["hasContent"] is True
    assert sorted(p["name"] for p in out.packs) == ["chapters", "content"]
    assert svc.publisher.status()["dirty"] == ["catalog"]
    svc.unpublish("titleContent", "T1", "a")
    assert store.get("titles", "T1")["hasContent"] is False


def test_approve_publishes_valid_and_reports_invalid_without_blocking():
    svc, store, _ = mk()
    for i, bad in (("T1", False), ("T2", False), ("T3", True)):
        store.set("titleContent", i, {"titleId": i, "summary": "" if bad else "s", "verification": "partial", "status": "needs_review", "version": 0})
    outs = svc.approve("titleContent", ["T1", "T2", "T3"], "a")
    assert [o.ok for o in outs] == [True, True, False] and ("summary", "required") in outs[2].issues
    assert store.get("titleContent", "T3")["status"] == "needs_review"
    assert manifest(store)["packs"]["content"]["rows"] == 2


def test_publish_due_publishes_past_skips_future_and_records_invalid_and_is_idempotent():
    svc, store, _ = mk()
    store.set("posts", "due", article(publishAt="2026-12-11T10:00:00Z"))
    store.set("posts", "future", article(publishAt="2026-12-13T10:00:00Z"))
    store.set("posts", "bad", article(publishAt="2026-12-11T10:00:00Z", excerpt="x" * 300))
    svc.publish_due()
    assert store.get("posts", "due")["status"] == "published" and "publishAt" not in store.get("posts", "due")
    assert store.get("posts", "future")["status"] == "draft"
    assert store.get("posts", "bad")["status"] == "draft" and store.get("posts", "bad")["scheduleError"]
    v = manifest(store)["packs"]["hub"]["v"]
    svc.publish_due()
    assert manifest(store)["packs"]["hub"]["v"] == v


def test_remove_samples_archives_only_mock_rebuilds_and_is_idempotent():
    svc, store, _ = mk()
    store.set("clubs", "mock", {"slug": "mock", "name": "M", "description": "d", "status": "published", "version": 1, "isMock": True})
    store.set("posts", "p1", article())
    svc.publish("article", "p1", "a")
    svc.publisher.publish_pack("hub", __import__("app.packs.rebuild", fromlist=["x"]).build_named_pack("hub", store))
    r = svc.remove_samples("a")
    assert r["archived"] == 1 and store.get("clubs", "mock")["status"] == "archived" and store.get("clubs", "tech")["status"] == "published"
    assert store.get("posts", "p1")["status"] == "published"
    writes = store.writes
    assert svc.remove_samples("a")["archived"] == 0 and store.writes == writes + 1  # only the audit entry


SETTINGS = {"quietStart": "22:00", "quietEnd": "07:00", "reelSessionSize": 10, "reelSessionsPerDay": 3, "assistantDailyLimit": 20,
            "opusPerUserPerDay": 3, "assistantMonthlyBudgetUsd": 25, "modelCheap": "claude-haiku-5-5", "modelDeep": "claude-opus-5-5",
            "xpWeeklyCap": 300, "ambientDefault": "soft-pad"}


def test_save_settings_validates_maps_and_bumps_config_version_once():
    svc, store, _ = mk()
    with pytest.raises(ContentInvalid):
        svc.save_settings({**SETTINGS, "reelSessionSize": 99}, "a")
    assert store.get("config", "app") is None
    r = svc.save_settings(SETTINGS, "a")
    cfg = store.get("config", "app")
    assert cfg["quietHours"] == {"start": "22:00", "end": "07:00"} and cfg["models"]["deep"] == "claude-opus-5-5"
    assert r["configV"] == 1 and manifest(store)["configV"] == 1
    assert svc.save_settings(SETTINGS, "a")["configV"] == 2


def test_defer_marks_dirty_without_writing_a_pack():
    svc, store, st = mk()
    store.set("posts", "p1", article())
    svc.publish("article", "p1", "a", defer=True)
    assert st.calls == [] and svc.publisher.status()["dirty"] == ["hub"]
    svc.publisher.publish_pending(lambda n: __import__("app.packs.rebuild", fromlist=["x"]).build_named_pack(n, store))
    assert manifest(store)["packs"]["hub"]["rows"] == 2
