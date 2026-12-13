"""Stage suggestion engine: unit tests plus fixtures on the real catalog (design master 8.5 findings)."""
import json
from pathlib import Path

import pytest

from app.roadmaps.suggest import (Candidate, Corpus, coverage_of, recency, stage_query, suggest_stage, tokens)

REPO = Path(__file__).resolve().parents[3]
WORKBOOK = REPO / "data" / "CIT_Library_Organized.xlsx"
VOCAB = REPO / "library-app" / "seed" / "topics" / "topics.csv"
ROADMAPS = REPO / "library-app" / "seed" / "content" / "v8" / "roadmaps.json"
NOW = 2026


def pack(rows, topics=("t-linux", "t-git")):
    cols = ["id", "title", "authors", "year", "depts", "callNo", "copies", "issuable", "hasContent", "acc0", "sec", "topics"]
    return {"schema": 1, "depts": ["CSE"], "sections": [], "topics": list(topics), "cols": cols,
            "rows": [[i, t, "A", y, [0], None, c, c, 0, 0, -1, tp] for i, t, y, c, tp in rows]}


TOPICS = [{"slug": "t-linux", "name": "Linux", "aliases": ["gnu linux", "shell"], "parent": "computer-systems"},
          {"slug": "computer-systems", "name": "Computer Systems", "aliases": [], "parent": ""},
          {"slug": "t-git", "name": "Git", "aliases": ["version control"], "parent": ""}]


def tiny():
    return Corpus.build(pack([("A", "Linux Shell Programming", 2022, 3, [0]), ("B", "Linux in a Nutshell", 2005, 3, [0]),
                              ("C", "Cooking for Engineers", 2022, 3, []), ("D", "Linux Kernel", 2010, 1, [0])]), topic_rows=TOPICS)


def test_tokens_fold_plurals_and_drop_stop_words():
    assert tokens("The Commands of Linux and Shells") == ["command", "linux", "shell"]


def test_bm25_prefers_the_title_with_more_query_terms_and_ignores_non_matches():
    c = tiny()
    s = c.bm25({"linux": 3.0, "shell": 3.0})
    assert s["A"] > s["B"] > 0 and "C" not in s
    assert all(0 <= v <= 1 for v in s.values())


def test_candidate_needs_lexical_evidence_not_only_a_shared_topic_tag():
    c = Corpus.build(pack([("A", "The Docker Book", 2022, 5, [0])], topics=("t-linux",)), topic_rows=TOPICS)
    st = {"title": "Kubernetes", "description": "Orchestrate pods.", "topics": ["t-linux"]}
    assert suggest_stage(st, c, NOW).coverage == "none"


def test_pinned_title_always_counts_and_comes_first():
    c = tiny()
    st = {"title": "Linux shell", "description": "d", "topics": ["t-linux"], "pinnedTitleIds": ["C", "ZZ"]}
    r = suggest_stage(st, c, NOW)
    assert r.suggested[0] == "C" and "ZZ" not in r.suggested


def test_unknown_topics_and_empty_corpus_do_not_crash():
    r = suggest_stage({"title": "Anything", "description": "x", "topics": ["nope"]}, Corpus.build(None), NOW)
    assert (r.suggested, r.coverage) == ([], "none")


def cand(year, copies=3, score=0.6):
    return Candidate("x", score, 0.5, 0.5, year, copies)


@pytest.mark.parametrize("cands,tech,want", [
    ([], True, "none"),
    ([cand(2022)], True, "thin"),
    ([cand(2005)], True, "dated"),
    ([cand(2005), cand(2009), cand(2019)], True, "dated"),
    ([cand(2005), cand(2009), cand(2019)], False, "good"),
    ([cand(2022), cand(2023)], True, "good"),
    ([cand(2022, copies=1)], False, "thin"),
    ([cand(2022, copies=1), cand(2023, copies=1)], False, "thin"),
    ([cand(2022, score=0.4), cand(2023, score=0.4)], False, "thin"),
])
def test_coverage_verdicts(cands, tech, want):
    assert coverage_of(cands, tech, NOW) == want


def test_recency_bonus_window():
    assert recency(2022, NOW) == 1.0 and recency(2018, NOW) == 1.0
    assert recency(2006, NOW) == 0.0 and 0 < recency(2012, NOW) < 1 and recency(None, NOW) == 0.5


def test_resolve_topics_by_alias_and_name():
    c = tiny()
    assert c.resolve_topics("Linux") == ["t-linux"]
    assert c.resolve_topics("learn version control") == ["t-git"]
    assert c.resolve_topics("Basket weaving") == []


def test_stage_query_weights_title_over_description():
    q = stage_query({"title": "Linux shell", "description": "kernel notes", "outcomes": ["pipes"]})
    assert q["linux"] == 3.0 and q["kernel"] == 1.0 and q["pipe"] == 1.0


# ---- real catalog (4,223 titles from the register workbook) ----
@pytest.fixture(scope="module")
def real():
    pytest.importorskip("openpyxl")
    if not WORKBOOK.exists():
        pytest.skip("register workbook not available")
    from app.catalog.importer import build_documents, read_workbook
    from app.packs.catalog import build_catalog_pack
    from app.topics.tagger import tag_title
    from app.topics.vocab import load_vocab

    docs = build_documents(read_workbook(WORKBOOK), set())
    v = load_vocab(VOCAB)
    for t in docs.titles.values():
        t["topics"] = tag_title(t, None, v, existing=[], removed=set())
    topics = [{"slug": t.slug, "name": t.name, "aliases": list(t.aliases), "parent": t.parent} for t in v.topics.values()]
    return Corpus.build(build_catalog_pack(docs.titles.values()), topic_rows=topics)


def coverage_map(real):
    out = {}
    for rm in json.loads(ROADMAPS.read_text()):
        for s in rm["stages"]:
            out[(rm["slug"], s["id"])] = suggest_stage(s, real, NOW)
    return out


def test_design_8_5_gaps_are_none(real):
    m = coverage_map(real)
    for key in [("devops", "git"), ("devops", "kubernetes"), ("devops", "iac"), ("ai-engineer", "llm-apps"),
                ("full-stack", "react")]:
        assert m[key].coverage == "none" and m[key].suggested == [], key


def test_design_8_5_linux_shell_books_are_dated(real):
    r = coverage_map(real)[("devops", "linux-shell")]
    assert r.coverage == "dated"
    assert {"T0583", "T0569", "T1203"} <= set(r.suggested)  # Practical Guide (2005), Kernel (2019), Nutshell (2009)


def test_design_8_5_covered_stages_are_good_and_single_book_stages_thin(real):
    m = coverage_map(real)
    for key in [("ai-engineer", "python-foundations"), ("ai-engineer", "data-structures-algorithms"), ("ai-engineer", "machine-learning"),
                ("devops", "networking"), ("devops", "cloud"), ("full-stack", "html-css"), ("full-stack", "software-engineering")]:
        assert m[key].coverage == "good", key
    assert m[("devops", "containers")].suggested == ["T1560"] and m[("devops", "containers")].coverage == "thin"
    assert m[("devops", "ci-cd")].suggested == ["T0967"] and m[("devops", "ci-cd")].coverage == "thin"  # one copy


def test_every_mock_roadmap_has_a_gap_stage(real):
    m = coverage_map(real)
    for slug in ("ai-engineer", "devops", "full-stack"):
        assert any(r.coverage == "none" for (s, _), r in m.items() if s == slug), slug


def test_custom_stage_linux_gets_library_books(real):
    topics = real.resolve_topics("Linux")
    assert "linux-unix" in topics
    r = suggest_stage({"title": "Linux", "description": "", "topics": topics}, real, NOW, topics=topics)
    assert r.suggested and r.coverage in ("dated", "good", "thin")


# ---- seed integrity (CI fails on an unknown Title_ID or topic) ----
def test_mock_roadmaps_link_only_real_title_ids_and_known_topics():
    import csv
    ids = {r["Title_ID"] for r in csv.DictReader(open(REPO / "data" / "titles.csv", encoding="utf-8"))}
    slugs = {r["slug"] for r in csv.DictReader(open(VOCAB, encoding="utf-8"))}
    rms = json.loads(ROADMAPS.read_text())
    assert [r["slug"] for r in rms] == ["ai-engineer", "devops", "full-stack"]
    for rm in rms:
        assert rm["isMock"] is True and 3 <= len(rm["stages"]) <= 15
        for s in rm["stages"]:
            assert set(s.get("pinnedTitleIds", [])) <= ids, (rm["slug"], s["id"])
            assert set(s["topics"]) <= slugs, (rm["slug"], s["id"])
    topics = json.loads((ROADMAPS.parent / "topics.json").read_text())
    assert {t["slug"] for t in topics} <= slugs and all(t["isMock"] and t["freeResources"] for t in topics)
