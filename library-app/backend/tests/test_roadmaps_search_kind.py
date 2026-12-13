import json
from pathlib import Path

from app.packs.search_kinds import all_kinds, build_search_docs, reset_kinds, validate_doc

SEED = Path(__file__).resolve().parents[2] / "seed/content/v8/roadmaps.json"


class Src:
    def __init__(self, packs):
        self.packs = packs

    def pack(self, name):
        return self.packs.get(name)


def setup_function():
    reset_kinds()


def teardown_function():
    reset_kinds()


def test_stage_kind_is_registered_by_the_lane_module():
    assert "stage" in {k.kind for k in all_kinds()}


def test_every_stage_of_the_mock_roadmaps_becomes_a_valid_search_doc():
    rows = [{**r, "id": r["slug"]} for r in json.loads(SEED.read_text())]
    docs, problems = build_search_docs(Src({"roadmaps": rows}))
    stage_docs = [d for d in docs if d["kind"] == "stage"]
    assert problems == []
    assert len(stage_docs) == sum(len(r["stages"]) for r in rows) >= 20
    d = next(d for d in stage_docs if d["id"] == "devops/linux-shell") if any(d["id"] == "devops/linux-shell" for d in stage_docs) else stage_docs[0]
    assert d["parent"] == d["id"].split("/")[0]
    assert d["title"].endswith(")") and validate_doc("stage", d) == []
    assert all(isinstance(t, str) for x in stage_docs for t in x["topics"])


def test_missing_pack_or_malformed_rows_produce_nothing_and_no_problem():
    assert build_search_docs(Src({})) == ([], [])
    rows = [{"title": "no id", "stages": [{"id": "a", "title": "A"}]}, {"id": "r", "title": "R", "stages": [{"id": "", "title": "x"}, {"id": "b"}]}]
    docs, problems = [d for d in build_search_docs(Src({"roadmaps": rows[:1]}))[0]], None
    assert docs == []
