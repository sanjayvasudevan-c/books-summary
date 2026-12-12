import importlib.util
import os
import pathlib
import sys

import pytest

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from test_catalog_model import REAL, make_workbook  # noqa: E402

pytestmark = [pytest.mark.emulator,
              pytest.mark.skipif(not os.environ.get("FIRESTORE_EMULATOR_HOST"), reason="needs Firestore emulator")]

SCRIPT = pathlib.Path(__file__).resolve().parents[1] / "scripts" / "import_catalog.py"
spec = importlib.util.spec_from_file_location("import_catalog_em", SCRIPT)
ic = importlib.util.module_from_spec(spec)
sys.modules["import_catalog_em"] = ic
spec.loader.exec_module(ic)


@pytest.fixture
def client():
    from google.auth.credentials import AnonymousCredentials
    from google.cloud import firestore

    c = firestore.Client(project="demo-library", credentials=AnonymousCredentials())
    for col in ("books", "titles", "availability", "meta"):
        for d in c.collection(col).stream():
            d.reference.delete()
    return c


def run(xlsx, capsys, *extra):
    assert ic.main(["--xlsx", str(xlsx), "--books-json", "", *extra]) == 0
    import json
    return json.loads(capsys.readouterr().out)


def test_fixture_import_twice_and_preserves_state(tmp_path, capsys, client):
    p = tmp_path / "c.xlsx"
    make_workbook(p)
    first = run(p, capsys)
    assert first["applied"]["written"] > 0
    b = client.collection("books").document("LIB1:ACC-1").get().to_dict()
    assert b["titleId"] == "T1" and b["status"] == "on_shelf" and b["resourceType"] == "issuable"
    assert client.collection("availability").document("ece").get().to_dict()["counts"] == {"T1": 2}
    assert client.collection("meta").document("accession").get().to_dict() == {"next": 5}
    assert run(p, capsys)["applied"]["written"] == 0
    client.collection("books").document("LIB1:ACC-1").update({"status": "borrowed"})
    out = run(p, capsys)
    assert client.collection("books").document("LIB1:ACC-1").get().to_dict()["status"] == "borrowed"
    assert client.collection("availability").document("ece").get().to_dict()["counts"] == {"T1": 1}
    assert out["applied"]["written"] == 1  # only the availability doc changed


@pytest.mark.skipif(not REAL.exists(), reason="real workbook not present")
def test_real_register_import_and_idempotent(capsys, client):
    first = run(REAL, capsys)
    assert first["plan"]["creates"] == 27082
    assert client.collection("books").count().get()[0][0].value == 22840
    assert client.collection("titles").count().get()[0][0].value == 4223
    assert client.collection("availability").count().get()[0][0].value == 18
    assert run(REAL, capsys)["applied"]["written"] == 0
