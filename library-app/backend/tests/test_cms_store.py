from app.cms.registry import COLLECTIONS, collection_for, pack_for, packs_for, type_of_doc
from app.cms.store import MemoryStore


def test_memory_store_roundtrip_and_isolation():
    s = MemoryStore()
    s.set("a", "1", {"x": 1})
    got = s.get("a", "1")
    got["x"] = 9
    assert s.get("a", "1") == {"x": 1}
    s.set("a", "1", {"y": 2}, merge=True)
    assert s.get("a", "1") == {"x": 1, "y": 2}
    assert s.get("a", "nope") is None and s.get_many("a", ["1", "2"]) == {"1": {"x": 1, "y": 2}}
    s.delete("a", "1")
    assert s.get("a", "1") is None


def test_list_where_order_limit():
    s = MemoryStore()
    for i, st in enumerate(["draft", "published", "draft"]):
        s.set("c", f"d{i}", {"status": st, "updatedAt": f"2026-01-0{i + 1}"})
    assert [r["id"] for r in s.list("c", where=[("status", "==", "draft")])] == ["d0", "d2"]
    assert [r["id"] for r in s.list("c", order_by="-updatedAt", limit=2)] == ["d2", "d1"]
    assert [r["id"] for r in s.list("c", where=[("status", "in", ["published"])])] == ["d1"]


def test_commit_batches_at_400():
    s = MemoryStore()
    s.commit([("c", str(i), {"i": i}, False) for i in range(1000)])
    assert s.commits == 3 and len(s.data["c"]) == 1000


def test_registry():
    assert pack_for("club", {}) == "hub" and pack_for("article", {}) == "hub"
    assert pack_for("weeklyIssue", {"week": "2026-W50"}) == "weekly-2026-W50"
    assert packs_for("titleContent", {}) == ["content", "chapters", "catalog"]
    assert collection_for("event") == "posts" and COLLECTIONS["posts"] == ("article", "podcast", "event")
    assert type_of_doc("posts", {"kind": "podcast"}) == "podcast" and type_of_doc("reels", {}) == "reel"
