import importlib.util
import os
import pathlib
import sys

import pytest

pytestmark = [pytest.mark.emulator,
              pytest.mark.skipif(not os.environ.get("FIRESTORE_EMULATOR_HOST"), reason="needs Firestore emulator")]

SCRIPTS = pathlib.Path(__file__).resolve().parents[1] / "scripts"


def load(name):
    spec = importlib.util.spec_from_file_location(name + "_em3", SCRIPTS / f"{name}.py")
    mod = importlib.util.module_from_spec(spec)
    sys.modules[name + "_em3"] = mod
    spec.loader.exec_module(mod)
    return mod


rsm = load("run_shelf_model")
NOW = "2026-12-12T00:00:00.000Z"
RULES = {"v": 3, "callRanges": [{"shelfId": "SH-CS-1", "bay": 2, "from": "621.30", "to": "621.50"}]}


@pytest.fixture
def client():
    from google.auth.credentials import AnonymousCredentials
    from google.cloud import firestore

    c = firestore.Client(project="demo-library", credentials=AnonymousCredentials())
    for col in ("locationEvents", "shelfModel", "config"):
        for d in c.collection(col).stream():
            d.reference.delete()
    return c


def event(c, i, bay=6, accepted=False):
    c.collection("locationEvents").document(f"e{i}").set({
        "copyId": f"LIB1:ACC-{i}", "dept": "CSE", "callNo": "621.381", "reason": "reshelve", "accepted": accepted,
        "to": {"shelfId": "SH-CS-1", "bay": bay, "row": 1}, "at": f"2026-12-0{i}T00:00:00.000Z"})


def test_cli_writes_shelf_model_docs_and_leaves_rules_byte_identical(client):
    client.collection("config").document("shelfRules").set(RULES)
    for i in (1, 2, 3):
        event(client, i)
    out = rsm.run(client, NOW)
    assert out["events"] == 3 and out["suggestions"] == 1
    assert client.collection("shelfModel").document("dept").get().to_dict()["counts"] == {"CSE": {"SH-CS-1:B6": 3}}
    items = client.collection("shelfModel").document("suggestions").get().to_dict()["items"]
    assert items[0]["to"] == {"shelfId": "SH-CS-1", "bay": 6} and items[0]["status"] == "open"
    assert client.collection("config").document("shelfRules").get().to_dict() == RULES


def test_second_run_is_idempotent_and_keeps_applied_status(client):
    client.collection("config").document("shelfRules").set(RULES)
    for i in (1, 2, 3):
        event(client, i)
    rsm.run(client, NOW)
    ref = client.collection("shelfModel").document("suggestions")
    doc = ref.get().to_dict()
    doc["items"][0]["status"] = "applied"
    ref.set(doc)
    out = rsm.run(client, NOW)
    assert out["events"] == 0 and out["wroteSuggestions"] is False
    assert ref.get().to_dict()["items"][0]["status"] == "applied"
    assert client.collection("shelfModel").document("dept").get().to_dict()["counts"] == {"CSE": {"SH-CS-1:B6": 3}}
