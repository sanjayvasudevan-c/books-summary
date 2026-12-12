import importlib.util
import json
import os
import pathlib
import sys

import pytest

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from test_catalog_model import make_workbook  # noqa: E402

pytestmark = [pytest.mark.emulator,
              pytest.mark.skipif(not os.environ.get("FIRESTORE_EMULATOR_HOST"), reason="needs Firestore emulator")]

SCRIPTS = pathlib.Path(__file__).resolve().parents[1] / "scripts"


def load(name):
    spec = importlib.util.spec_from_file_location(name + "_em2", SCRIPTS / f"{name}.py")
    mod = importlib.util.module_from_spec(spec)
    sys.modules[name + "_em2"] = mod
    spec.loader.exec_module(mod)
    return mod


ic, sp = load("import_catalog"), load("seed_placement")
COLS = ("books", "titles", "availability", "meta", "shelves", "config", "shelfModel", "placementRuns", "locationEvents", "bookCustody")


@pytest.fixture
def client():
    from google.auth.credentials import AnonymousCredentials
    from google.cloud import firestore

    c = firestore.Client(project="demo-library", credentials=AnonymousCredentials())
    for col in COLS:
        for d in c.collection(col).stream():
            d.reference.delete()
    return c


@pytest.fixture
def xlsx(tmp_path, client):
    p = tmp_path / "c.xlsx"
    make_workbook(p)
    assert ic.main(["--xlsx", str(p), "--books-json", ""]) == 0
    return p


def run(xlsx, tmp_path, capsys, *extra):
    capsys.readouterr()
    assert sp.main(["--xlsx", str(xlsx), "--out", str(tmp_path / "out"), "--apply", *extra]) == 0
    return json.loads(capsys.readouterr().out)


def test_apply_writes_loc_shelves_rules_memory_run_and_batch_events(xlsx, tmp_path, capsys, client):
    rep = run(xlsx, tmp_path, capsys)
    w = rep["applied"]["written"]
    assert w["books"] == 4 and w["rules"] == 1 and w["run"] == 1 and w["events"] == 1
    b = client.collection("books").document("LIB1:ACC-1").get().to_dict()
    assert b["loc"]["source"] == "seed" and b["shelfId"] == b["loc"]["shelfId"] and b["row"] == b["loc"]["row"]
    assert b["status"] == "on_shelf"
    used = sum(s["used"] for d in client.collection("shelves").stream() for s in d.to_dict()["slots"].values())
    assert used == 4
    assert client.collection("config").document("shelfRules").get().to_dict()["v"] == 1
    assert client.collection("titles").document("T1").get().to_dict()["locMemory"]["current"]
    assert len(list(client.collection("placementRuns").stream())) == 1
    ev = [d.to_dict() for d in client.collection("locationEvents").stream()]
    assert len(ev) == 1 and ev[0]["reason"] == "seed" and ev[0]["count"] == 4


def test_reapply_writes_nothing(xlsx, tmp_path, capsys, client):
    run(xlsx, tmp_path, capsys)
    again = run(xlsx, tmp_path, capsys)
    assert again["applied"]["totalWrites"] == 0


def test_confirmed_copy_is_left_alone_then_reseeded_with_flag(xlsx, tmp_path, capsys, client):
    run(xlsx, tmp_path, capsys)
    ref = client.collection("books").document("LIB1:ACC-1")
    ref.update({"loc": {"shelfId": "SH-EC-1", "bay": 9, "row": 4, "source": "suggest", "confirmedBy": "u", "confirmedAt": "t"}})
    out = run(xlsx, tmp_path, capsys)
    assert out["applied"]["skippedConfirmed"] == 1 and ref.get().to_dict()["loc"]["bay"] == 9
    used = client.collection("shelves").document("SH-EC-1").get().to_dict()["slots"]["B09R4"]["used"]
    assert used == 1
    out = run(xlsx, tmp_path, capsys, "--reseed-confirmed")
    assert ref.get().to_dict()["loc"]["source"] == "seed"
