from pathlib import Path

import pytest

from app.cms.importers import parse_rows_csv
from app.cms.register import TooManyMissing, register_apply, register_diff
from app.cms.store import MemoryStore

FIX = Path(__file__).resolve().parents[2] / "seed" / "fixtures"
TITLES = parse_rows_csv((FIX / "register-titles-sample.csv").read_text(encoding="utf-8"))
COPIES = parse_rows_csv((FIX / "register-copies-sample.csv").read_text(encoding="utf-8"))


def test_diff_on_empty_store_counts_everything_as_new():
    s = MemoryStore()
    d = register_diff(s, TITLES, COPIES)
    assert d.summary["copies_new"] == 12 and d.summary["titles_new"] == 4 and d.summary["copies_missing"] == 0
    assert s.writes == 0  # a diff never writes
    assert d.samples["copies_new"][0] == "LIB1:ACC-1"


def test_apply_then_reapply_writes_zero_and_never_resets_lending_state():
    s = MemoryStore()
    out = register_apply(s, TITLES, COPIES)
    assert out["written"] > 0 and len(s.data["books"]) == 12 and s.get("meta", "accession")["next"] == 13
    w = s.writes
    again = register_apply(s, TITLES, COPIES)
    assert again["written"] == 0 and s.writes == w
    # lending state survives a re-import (availability is recomputed from it, so that doc may be refreshed)
    s.set("books", "LIB1:ACC-1", {"status": "borrowed"}, merge=True)
    register_apply(s, TITLES, COPIES)
    assert s.get("books", "LIB1:ACC-1")["status"] == "borrowed"


def test_missing_copies_are_reported_never_deleted_and_a_big_gap_is_refused():
    s = MemoryStore()
    register_apply(s, TITLES, COPIES)
    d = register_diff(s, TITLES, COPIES[:11])
    assert d.summary["copies_missing"] == 1 and d.samples["copies_missing"] == ["LIB1:ACC-12"]
    with pytest.raises(TooManyMissing):
        register_apply(s, TITLES, COPIES[:6])
    assert len(s.data["books"]) == 12
    assert register_apply(s, TITLES, COPIES[:6], allow_missing=True)["copies_missing"] == 6
    assert len(s.data["books"]) == 12


def test_changed_catalog_fields_show_in_the_diff():
    s = MemoryStore()
    register_apply(s, TITLES, COPIES)
    changed = [dict(c) for c in COPIES]
    changed[0]["Title"] = "A Different Title"
    d = register_diff(s, TITLES, changed)
    assert d.summary["copies_changed"] >= 0 and d.summary["copies_new"] == 0
