import csv
import importlib.util
import json
from pathlib import Path

import pytest

from app.cms.store import MemoryStore
from app.reels import ambient_seed as A

REPO = Path(__file__).resolve().parents[3]
SEED = REPO / "library-app" / "seed" / "content" / "v7"
REELS = json.loads((SEED / "reels.json").read_text(encoding="utf-8"))
TITLES = {r["Title_ID"]: r for r in csv.DictReader(open(REPO / "data" / "titles.csv", encoding="utf-8", newline=""))}
BOOKS = {b["title_id"]: b for b in json.loads((REPO / "data" / "books.json").read_text(encoding="utf-8"))}
ALL_TYPES = {"hook", "fact", "concept", "quiz", "stat", "analogy", "myth", "where", "roadmap", "club"}


def test_ten_mock_reels_one_per_type():
    assert len(REELS) == 10
    assert {r["type"] for r in REELS} == ALL_TYPES
    assert all(r["isMock"] is True for r in REELS)
    assert len({r["id"] for r in REELS}) == 10


def test_every_book_is_a_real_title_and_has_a_summary_entry():
    titled = [r for r in REELS if r.get("titleId")]
    assert len(titled) == 8
    for r in titled:
        assert r["titleId"] in TITLES, r["id"]
        assert r["titleId"] in BOOKS, f"{r['id']} should be built from a books.json entry"
        if r["ctaKind"] == "title":
            assert r["ctaId"] == r["titleId"]


def test_text_comes_from_books_json():
    by = {r["id"]: r for r in REELS}
    assert BOOKS["T1551"]["hook"].startswith(by["v7-reel-01"]["headline"].rstrip("."))
    assert "dinosaur" in BOOKS["T1326"]["interesting_facts"][0] and "dinosaur" in by["v7-reel-02"]["headline"]
    assert BOOKS["T0635"]["hook"].startswith(by["v7-reel-08"]["body"].rstrip("."))
    assert "374" in BOOKS["T4046"]["hotspot_concepts"][0]["concept"] and by["v7-reel-05"]["statValue"].startswith("374")
    assert TITLES["T4046"]["Total Copies"] == "195" and "195 copies" in by["v7-reel-05"]["body"]


def test_where_card_never_stores_a_location():
    where = next(r for r in REELS if r["type"] == "where")
    blob = json.dumps(where)
    for needle in ("Section", "SH-", "shelf", "Shelf", "bay", "Call no"):
        assert needle not in blob
    assert not {"location", "shelfId", "slot", "section"} & set(where)


def test_limits_of_the_cms_spec():
    for r in REELS:
        assert len(r["headline"]) <= 90 and len(r.get("body", "")) <= 220
        assert all(len(b) <= 90 for b in r.get("bullets", []))


def test_the_dry_run_validates_all_ten_with_the_real_validators(capsys):
    spec = importlib.util.spec_from_file_location("seed_content", Path(__file__).resolve().parents[1] / "scripts" / "seed_content.py")
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    assert m.main([]) == 0
    out = json.loads(capsys.readouterr().out)
    assert out["types"]["reel"]["rows"] == 10


# ---- ambient upload ----
class Blob:
    def __init__(self, name, log):
        self.name, self.log = name, log

    def upload_from_string(self, data, content_type):
        self.log.append((self.name, len(data), content_type, self.metadata["firebaseStorageDownloadTokens"]))


class Bucket:
    def __init__(self):
        self.log = []

    def blob(self, name):
        return Blob(name, self.log)


def test_plan_matches_manifest_and_storage_rules():
    tracks = A.plan()
    assert [t["id"] for t in tracks] == ["soft-pad", "rain-hush", "warm-drone", "night-bells"]
    assert all(t["bytes"] < 300 * 1024 for t in tracks)
    assert {r.get("ambient") for r in REELS} <= {t["id"] for t in tracks}


def test_upload_registers_the_loops_for_the_client():
    b, store = Bucket(), MemoryStore()
    res = A.upload_ambient(b, "demo-library.appspot.com", store, emulator_host="127.0.0.1:9199")
    assert res["uploaded"] == 4 and len(b.log) == 4 and {c[2] for c in b.log} == {"audio/mp4"}
    doc = store.get("config", "ambient")
    assert [t["id"] for t in doc["tracks"]] == ["soft-pad", "rain-hush", "warm-drone", "night-bells"]
    t0 = doc["tracks"][0]
    assert t0["path"] == "ambient/soft-pad.m4a" and t0["url"].startswith("http://127.0.0.1:9199/v0/b/demo-library.appspot.com/o/ambient%2Fsoft-pad.m4a?alt=media&token=")
    assert t0["url"].endswith(b.log[0][3])


def test_plan_refuses_oversized_or_unencoded(tmp_path):
    (tmp_path / "manifest.json").write_text(json.dumps({"encoded": True, "tracks": [{"id": "x", "file": "x.m4a"}]}))
    (tmp_path / "x.m4a").write_bytes(b"0" * (300 * 1024))
    with pytest.raises(A.AmbientSeedError, match="limit"):
        A.plan(tmp_path)
    (tmp_path / "manifest.json").write_text(json.dumps({"encoded": False, "tracks": []}))
    with pytest.raises(A.AmbientSeedError, match="not encoded"):
        A.plan(tmp_path)


def test_script_refuses_without_emulator(monkeypatch, capsys):
    spec = importlib.util.spec_from_file_location("seed_ambient", Path(__file__).resolve().parents[1] / "scripts" / "seed_ambient.py")
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    monkeypatch.delenv("FIRESTORE_EMULATOR_HOST", raising=False)
    assert m.main([]) == 1
    assert "emulator only" in capsys.readouterr().err
    assert m.main(["--dry-run"]) == 0
