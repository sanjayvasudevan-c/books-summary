import json
from pathlib import Path

from app.topics.tagger import apply_llm_results, build_batch_requests, ddc_number, ddc_topics, summary_topics, tag_title
from app.topics.vocab import load_vocab
from scripts.gen_topics_seed import OUT

V = load_vocab(OUT)
SAMPLE = json.loads((Path(__file__).resolve().parents[2] / "seed" / "fixtures" / "tagging-sample.json").read_text())


def title(**kw):
    return {"id": "x", "title": "Untitled", "callNoClean": None, **kw}


def test_ddc_number_repairs_dropped_leading_zeros():
    assert ddc_number("005.7585 CAR") == "005.7585" and ddc_number("5.133") == "005.133" and ddc_number("25") == "025"
    assert ddc_number("RAM") is None and ddc_number(None) is None


def test_ddc_longest_prefix_wins_and_caps_at_two():
    assert ddc_topics("005.7585 CAR", V) == ["database-management"]  # 005.7585 beats the 005.74/005.75 area prefixes
    assert ddc_topics("025.04 BAE", V) == ["information-retrieval"]
    assert ddc_topics("999", V) == [] and ddc_topics(None, V) == []
    assert len(ddc_topics("621.3", V)) <= 2


def test_summary_alias_match_with_plural_fold():
    t = title(title="Something")
    got = summary_topics(t, {"keyTopics": ["Operating systems", "Process scheduling"], "subjectsServed": []}, V)
    assert "operating-systems" in got
    got2 = summary_topics(t, {"keyTopics": ["Operating system concepts"], "subjectsServed": []}, V)
    assert "operating-systems" in got2


def test_tag_title_sources_and_order():
    t = title(title="Understanding the Linux Kernel", callNoClean="5.432")
    out = tag_title(t, {"keyTopics": ["Virtual memory and paging"], "subjectsServed": ["Operating Systems"]}, V, existing=[], removed=set())
    srcs = {e["slug"]: e["source"] for e in out}
    assert srcs["operating-systems"] == "summary" and srcs["linux-unix"] in ("summary", "ddc")
    ranks = [{"admin": 0, "summary": 1, "ddc": 2, "llm": 3}[e["source"]] for e in out]
    assert ranks == sorted(ranks)
    assert out == tag_title(t, {"keyTopics": ["Virtual memory and paging"], "subjectsServed": ["Operating Systems"]}, V, existing=[], removed=set())


def test_admin_entry_survives_a_retag_and_removed_is_never_added():
    t = title(title="Soil", callNoClean="624.15136")
    existing = [{"slug": "poetry", "source": "admin"}, {"slug": "calculus", "source": "ddc"}]
    out = tag_title(t, None, V, existing=existing, removed={"soil-mechanics"})
    slugs = {e["slug"]: e["source"] for e in out}
    assert slugs["poetry"] == "admin" and "calculus" not in slugs and "soil-mechanics" not in slugs
    assert any(e["slug"] == "foundation-engineering" for e in out)  # falls back to the next-longest prefix (624.15)


def test_admin_beats_machine_for_same_slug_and_no_match_invents_nothing():
    t = title(title="Zzz qqq")
    assert tag_title(t, None, V, existing=[], removed=set()) == []
    keep = [{"slug": "calculus", "source": "admin"}]
    assert tag_title(t, None, V, existing=keep, removed=set()) == keep
    t2 = title(title="Calculus", callNoClean="515")
    out = tag_title(t2, None, V, existing=keep, removed=set())
    assert [e for e in out if e["slug"] == "calculus"] == [{"slug": "calculus", "source": "admin"}]


def test_cap_twelve_keeps_all_admin_first():
    many = [{"slug": s, "source": "admin"} for s in list(V.topics)[:14]]
    out = tag_title(title(title="Calculus differential equations linear algebra"), None, V, existing=many, removed=set())
    assert len(out) == 14 and all(e["source"] == "admin" for e in out)
    out2 = tag_title(title(title="Calculus differential equations linear algebra statistics numerical methods probability theory graph theory number theory complex analysis"),
                     None, V, existing=[], removed=set())
    assert len(out2) <= 12


def test_sample_fixture_gets_expected_topics():
    by = {t["id"]: t for t in SAMPLE["titles"]}
    got = {i: {e["slug"] for e in tag_title(t, SAMPLE["content"].get(i), V, existing=[], removed=set())} for i, t in by.items()}
    assert "database-management" in got["F002"] and "computer-graphics" in got["F003"] and "linux-unix" in got["F004"]
    assert "soil-mechanics" in got["F008"] and "information-retrieval" in got["F009"] and "heat-mass-transfer" in got["F010"]
    assert "emotional-intelligence" in got["F007"] and "discrete-mathematics" in got["F005"]


def test_batch_requests_and_llm_results():
    reqs = build_batch_requests([{"id": "F001", "title": "Hadoop Operations", "callNoClean": "004.36"}], V, max_slugs=5)
    assert reqs[0]["custom_id"] == "F001" and len(reqs[0]["allowed_slugs"]) == 5 and "Hadoop Operations" in reqs[0]["prompt"]
    titles = {"F001": {"topics": [{"slug": "big-data", "source": "admin"}], "topicsRemoved": ["cloud-computing"]}, "F002": {}}
    lines = [
        json.dumps({"custom_id": "F001", "slugs": ["big-data", "distributed-systems", "not-a-topic", "cloud-computing"]}),
        json.dumps({"custom_id": "F002", "slugs": ["databases-data", "bogus", "nosql-databases"]}),
        json.dumps({"custom_id": "NOPE", "slugs": ["calculus"]}),
        "not json", "",
    ]
    stats = {}
    out = apply_llm_results(lines, V, titles, stats)
    assert stats == {"rejected_slugs": 2, "bad_lines": 1, "unknown_titles": 1, "titles": 2}
    f1 = next(o for o in out if o["titleId"] == "F001")
    assert f1["topics"][0] == {"slug": "big-data", "source": "admin"} and f1["added"] == ["distributed-systems"]
    f2 = next(o for o in out if o["titleId"] == "F002")
    assert all(e["source"] == "llm" for e in f2["topics"]) and len(f2["topics"]) == 2


def test_llm_max_five_per_title():
    slugs = list(V.topics)[:9]
    out = apply_llm_results([json.dumps({"custom_id": "a", "slugs": slugs})], V, {"a": {}})
    assert len(out[0]["topics"]) == 5
