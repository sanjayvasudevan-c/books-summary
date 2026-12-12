import json
from pathlib import Path

from app.cms.books_json import books_json_to_title_content, import_books_json
from app.cms.service import CmsService
from app.cms.store import MemoryStore
from app.packs.publisher import MemoryPackStorage, Publisher

SAMPLE = json.loads((Path(__file__).resolve().parents[2] / "seed" / "fixtures" / "books-json-sample.json").read_text())
IDS = {"T4046", "T4134", "T3388", "T3568"}  # T9999 (ghost) and most similar ids are not in the catalog


def mk():
    store, st = MemoryStore(), MemoryPackStorage()
    return CmsService(store, Publisher(store, st), lambda: set(IDS), lambda: "2026-12-12T00:00:00Z"), store, st


def test_mapping_renames_fields_drops_missing_similar_and_cuts_chapters():
    entry = next(e for e in SAMPLE if e["title_id"] == "T4134")
    v, rep = books_json_to_title_content(entry, IDS)
    assert v["titleId"] == "T4134" and len(v["chapters"]) == 80 and rep["chaptersCut"] == 10
    assert set(v["similar"]) <= IDS and rep["droppedSimilar"] == len(entry["similar_in_library"]) - len(v["similar"]) and rep["droppedSimilar"] >= 5
    assert all(set(h) <= {"concept", "angle"} for h in v["hotspots"]) and "notes" not in v and "catalog" not in v
    assert v["keyTopics"] == entry["key_topics"] and v["facts"] == entry["interesting_facts"] and v["editionNote"] == entry["edition_note"]


def test_status_rule_verified_publishes_others_go_to_review_and_unknown_title_rejected():
    svc, store, st = mk()
    r = import_books_json(svc, SAMPLE, mode="publish", actor="a")
    verdicts = {e["title_id"]: e["verification"] for e in SAMPLE}
    assert verdicts["T4046"] == "verified"
    assert store.get("titleContent", "T4046")["status"] == "published"
    for tid in ("T4134", "T3388"):
        assert store.get("titleContent", tid)["status"] == "needs_review"
    assert [x["key"] for x in r.rejected] == ["T9999"] and r.rejected[0]["issues"] == [["titleId", "bad_ref"]]
    assert r.published == ["T4046"] and r.extra["verificationCounts"]["verified"] >= 1
    content = [c for c in st.calls if c[1] == "content"]
    assert len(content) == 1


def test_draft_mode_publishes_nothing_and_rerun_writes_nothing():
    svc, store, st = mk()
    import_books_json(svc, SAMPLE, mode="draft", actor="a")
    assert store.get("titleContent", "T4046")["status"] == "draft" and st.calls == []
    w = store.writes
    r = import_books_json(svc, SAMPLE, mode="draft", actor="a")
    assert store.writes == w and sorted(r.unchanged) == ["T3388", "T4046", "T4134"]


def test_reimport_never_overwrites_admin_edited_content():
    svc, store, _ = mk()
    import_books_json(svc, SAMPLE, mode="draft", actor="a")
    store.set("titleContent", "T4046", {**store.get("titleContent", "T4046"), "summary": "Hand edited", "updatedAt": "2026-12-14T00:00:00Z"})
    r = import_books_json(svc, SAMPLE, mode="draft", actor="a")
    assert {"key": "T4046", "reason": "admin_edited"} in r.skipped and store.get("titleContent", "T4046")["summary"] == "Hand edited"
