"""The V6 mock seeds: valid, mock, original-size, published through the same import path, and visible in the packs."""
import gzip
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import seed_content as sc  # noqa: E402
from app.packs.rebuild import build_named_pack  # noqa: E402
from app.samples.content import load_content, read_seed_dir  # noqa: E402

V6 = Path(__file__).resolve().parents[2] / "seed" / "content" / "v6"
FIX = Path(__file__).resolve().parents[2] / "seed" / "fixtures" / "cms-content"


def rows():
    return read_seed_dir(V6)


def test_counts_and_mock_flag():
    r = rows()
    assert {k: len(v) for k, v in r.items()} == {"article": 4, "club": 1, "event": 2, "podcast": 2, "weeklyIssue": 1}
    assert all(x["isMock"] is True for v in r.values() for x in v)


def test_articles_are_400_to_700_words():
    for a in rows()["article"]:
        assert 400 <= len(a["body"].split()) <= 700, a["id"]


def test_issue_has_five_news_five_repos_with_example_org_urls():
    issue = rows()["weeklyIssue"][0]
    assert issue["week"] == "2026-W50"
    kinds = [i["kind"] for i in issue["items"]]
    assert kinds.count("news") == 5 and kinds.count("repo") == 5
    assert all(re.match(r"https://example\.org/", i["url"]) and len(i["note"]) <= 240 for i in issue["items"])
    assert all(i["linkedTitleIds"] for i in issue["items"])


def test_podcasts_have_links_and_notes_only():
    for p in rows()["podcast"]:
        assert p["audioUrl"].startswith("https://") and p["showNotes"] and "audioFile" not in p


def test_dry_run_passes_and_pack_is_built_after_publishing_over_the_v4_fixtures():
    assert sc.main(["--dirs", str(V6.parent)]) == 0
    svc = sc.memory_service(sc.catalog_title_ids())
    rep = load_content(svc, [FIX, V6], apply=True, require_mock=True, mode="publish")
    assert not [r for e in rep.values() for r in e.get("rejected", []) + e.get("publishFailed", [])]
    hub = build_named_pack("hub", svc.store)["rows"]
    assert {r["kind"] for r in hub} == {"club", "article", "podcast", "event"}
    assert sum(1 for r in hub if r["kind"] == "article" and r["id"].startswith("tc-art")) == 4
    wk = build_named_pack("weekly-2026-W50", svc.store)["rows"]
    assert len(wk) == 1 and len(wk[0]["items"]) == 10 and "Sample issue" in wk[0]["title"] or "sample" in wk[0]["title"].lower()
    stored = json.loads(gzip.decompress(svc.publisher.storage.read("weekly-2026-W50", svc.publisher.manifest()["packs"]["weekly-2026-W50"]["v"])))
    assert "sample" in stored["rows"][0]["title"].lower() and len(stored["rows"][0]["items"]) == 10  # the V6 issue, not the V4 fixture
