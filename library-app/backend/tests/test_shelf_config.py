import json
import pathlib

import pytest

from app.shelf.config import load_config, rules_document, shelf_documents, validate_config

SEED = pathlib.Path(__file__).resolve().parents[2] / "seed"


def test_seed_config_is_valid_and_default_geometry():
    raw = json.loads((SEED / "shelf-config.json").read_text())
    assert validate_config(raw) == []
    cfg = load_config(SEED / "shelf-config.json")
    assert [s.shelf_id for s in cfg.shelves] == ["SH-CS-1", "SH-CS-2", "SH-EC-1", "SH-ME-1", "SH-PH-1", "SH-CE-1", "SH-REF-1"]
    assert all((s.bays, s.rows, s.slot_capacity) == (17, 7, 35) for s in cfg.shelves)
    assert cfg.shelves[0].bays * cfg.shelves[0].rows * cfg.shelves[0].slot_capacity == 4165


@pytest.mark.parametrize("case", json.loads((SEED / "fixtures/shelf-config-invalid.json").read_text()), ids=lambda c: c["name"])
def test_invalid_configs(case):
    errs = validate_config(case["config"])
    assert any(case["error"] in e for e in errs), errs


def test_load_config_rejects_invalid(tmp_path):
    bad = json.loads((SEED / "fixtures/shelf-config-invalid.json").read_text())[0]["config"]
    p = tmp_path / "c.json"
    p.write_text(json.dumps(bad))
    with pytest.raises(ValueError):
        load_config(p)


def test_shelf_documents_slot_keys():
    cfg = load_config(SEED / "shelf-config.json")
    docs = shelf_documents(cfg, {"SH-CS-1": {"B01R1": 3}})
    d = docs["SH-CS-1"]
    assert len(d["slots"]) == 119 and d["slots"]["B01R1"] == {"cap": 35, "used": 3}
    assert d["slots"]["B17R7"] == {"cap": 35, "used": 0}
    assert d["label"] == "North Shelf 1" and d["order"] == 1 and d["rows"] == 7


def test_rules_document_roundtrip():
    cfg = load_config(SEED / "shelf-config.json")
    r = rules_document(cfg, [{"shelfId": "SH-CS-1", "bay": 1, "from": "004", "to": "005"}], 3)
    assert r["v"] == 3 and r["fillTarget"] == 0.8 and r["callRanges"][0]["bay"] == 1
    assert r["deptDefault"]["CSE"] == ["SH-CS-1", "SH-CS-2"] and r["textbookBank"] == {"enabled": False, "shelfId": None}
