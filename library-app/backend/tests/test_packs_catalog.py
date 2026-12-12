import gzip
import hashlib
import json
import pathlib
import subprocess
import sys

import pytest

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from test_catalog_model import REAL, make_workbook  # noqa: E402

from app.catalog.importer import build_documents, read_workbook  # noqa: E402
from app.packs.builder import encode_pack, next_manifest  # noqa: E402
from app.packs.catalog import COLS, build_catalog_pack  # noqa: E402

BACKEND = pathlib.Path(__file__).resolve().parents[1]


def titles_for(tmp_path):
    p = tmp_path / "c.xlsx"
    make_workbook(p)
    return list(build_documents(read_workbook(p), {"T2"}).titles.values())


def test_pack_shape_and_determinism(tmp_path):
    titles = titles_for(tmp_path)
    a = build_catalog_pack(titles)
    b = build_catalog_pack(list(reversed(titles)))
    assert a == b and a["schema"] == 1 and a["cols"] == COLS
    assert [r[0] for r in a["rows"]] == ["T1", "T2"]
    row = dict(zip(a["cols"], a["rows"][0]))
    assert row["depts"] == [a["depts"].index("ECE"), a["depts"].index("EEE")]
    assert row["copies"] == 3 and row["issuable"] == 2 and row["acc0"] == 1
    assert a["sections"][row["sec"]] == "SH-EC-1"
    assert dict(zip(a["cols"], a["rows"][1]))["hasContent"] == 1


def test_encode_is_stable_and_hashed(tmp_path):
    pack = build_catalog_pack(titles_for(tmp_path))
    x, y = encode_pack(pack), encode_pack(pack)
    assert x.gz == y.gz and x.sha256 == hashlib.sha256(x.raw).hexdigest()
    assert gzip.decompress(x.gz) == x.raw and x.bytes == len(x.raw) and x.rows == 2
    assert json.loads(x.raw)["rows"] == pack["rows"]


def test_next_manifest_bumps_only_on_change(tmp_path):
    blob = encode_pack(build_catalog_pack(titles_for(tmp_path)))
    m1 = next_manifest(None, "catalog", blob, "u1", "t1")
    assert m1["packs"]["catalog"]["v"] == 1
    assert next_manifest(m1, "catalog", blob, "u2", "t2") == m1
    other = encode_pack({**build_catalog_pack(titles_for(tmp_path)), "depts": ["x"]})
    m2 = next_manifest(m1, "catalog", other, "u3", "t3")
    assert m2["packs"]["catalog"]["v"] == 2 and m2["packs"]["catalog"]["url"] == "u3"
    m3 = next_manifest({"packs": {"search": {"v": 4}}}, "catalog", blob, "u", "t")
    assert m3["packs"]["search"] == {"v": 4} and m3["packs"]["catalog"]["v"] == 1


def test_cli_writes_folder(tmp_path):
    xlsx = tmp_path / "c.xlsx"
    make_workbook(xlsx)
    out = tmp_path / "out"
    r = subprocess.run([sys.executable, str(BACKEND / "scripts" / "build_packs.py"), "--xlsx", str(xlsx),
                        "--books-json", "", "--out", str(out)], capture_output=True, text=True)
    assert r.returncode == 0, r.stderr
    assert (out / "catalog.v1.json.gz").exists()
    man = json.loads((out / "manifest.json").read_text())
    assert man["packs"]["catalog"]["v"] == 1
    r2 = subprocess.run([sys.executable, str(BACKEND / "scripts" / "build_packs.py"), "--xlsx", str(xlsx),
                         "--books-json", "", "--out", str(out)], capture_output=True, text=True)
    assert json.loads((out / "manifest.json").read_text()) == man  # unchanged content, same version


@pytest.mark.skipif(not REAL.exists(), reason="real workbook not present")
def test_real_pack_size():
    titles = list(build_documents(read_workbook(REAL), set()).titles.values())
    blob = encode_pack(build_catalog_pack(titles))
    print("REAL PACK", blob.rows, "rows raw", blob.bytes, "gz", len(blob.gz))
    assert blob.rows == 4223 and len(blob.gz) <= 300_000 and blob.bytes <= 1_200_000


def test_topics_column_is_additive_sorted_and_schema_stays_one(tmp_path):
    titles = titles_for(tmp_path)
    titles[0]["topics"] = [{"slug": "zeta", "source": "ddc"}, {"slug": "alpha", "source": "admin"}]
    pack = build_catalog_pack(titles)
    assert pack["schema"] == 1 and pack["cols"][-1] == "topics" and pack["topics"] == ["alpha", "zeta"]
    row = dict(zip(pack["cols"], pack["rows"][0]))
    assert [pack["topics"][i] for i in row["topics"]] == ["alpha", "zeta"]
    assert dict(zip(pack["cols"], pack["rows"][1]))["topics"] == []  # none is an empty list, never missing
