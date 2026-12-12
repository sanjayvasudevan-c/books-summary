import json
import pathlib

import openpyxl
import pytest

from app.catalog.importer import build_documents, read_workbook
from app.catalog.model import copy_id, dept_slug, normalize_call_no
from app.catalog.sections import default_section

ROOT = pathlib.Path(__file__).resolve().parents[2]
REAL = ROOT.parent / "data" / "CIT_Library_Organized.xlsx"
PARITY = json.loads((ROOT / "seed" / "fixtures" / "catalog-parity.json").read_text())

TITLE_HDR = ["Title_ID", "Title", "Authors", "Publisher", "Year", "Edition", "Department", "Call No", "ISBN-13",
             "Total Copies", "Issuable Copies", "Reference Copies", "Accession Numbers", "First Acquired", "Last Acquired"]
COPY_HDR = ["Acc.No.", "Title_ID", "Title", "Author", "Publisher", "Year of Publication", "Edition", "Price",
            "Department", "Department_Normalized", "Call.No", "Resource Type", "Acq.Date", "ISBN_Raw", "ISBN13",
            "ISBN_Status", "Flags"]


def make_workbook(path):
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Titles"
    ws.append(TITLE_HDR)
    ws.append(["T1", "Algo", "Cormen T", "MIT", 2009, "Indian", "ECE; EEE", "005.1 COR", "9780000000001", 3, 2, 1, "1-3", None, None])
    ws.append(["T2", "Heat", "Kothandaraman", "NAI", 2018, "Indian", "Mech", None, None, 1, 1, 0, "4", None, None])
    cs = wb.create_sheet("Copies")
    cs.append(COPY_HDR)

    def row(acc, tid, title, dept, call, rtype, flags):
        cs.append([acc, tid, title, "Auth", "Pub", 2009, "Indian", 10, dept, dept, call, rtype, None, "0", None, "missing", flags])

    row(1, "T1", "Algo", "ECE", "005.1 cor", "Issuable", "missing_isbn; missing_price")
    row(2, "T1", "Algo", "ECE", "005.1 cor", "Issuable", None)
    row(3, "T1", "Algo", "EEE", "005.1 cor", "Reference", None)
    row(4, "T2", "Heat", "Mech", None, "Issuable", "missing_call_no")
    wb.create_sheet("Departments").append(["Department", "Unique Titles"])
    wb.save(path)


def test_dept_slug_and_copy_id_parity():
    for raw, slug in PARITY["slugs"]:
        assert dept_slug(raw) == slug
    for acc, cid in PARITY["copyIds"]:
        assert copy_id(acc) == cid


@pytest.mark.parametrize("dept,call,rtype,expected", [
    ("CSE", "005.13", "Issuable", "SH-CS-1"), ("CSE", "006.3", "Issuable", "SH-CS-2"),
    ("CSE", None, "Issuable", "SH-CS-2"), ("AI-DS", None, "Issuable", "SH-CS-2"), ("CSBS", "004", "Issuable", "SH-CS-2"),
    ("ECE", "621", "Issuable", "SH-EC-1"), ("BME", None, "Issuable", "SH-EC-1"), ("Mech", "1", "Issuable", "SH-ME-1"),
    ("Mctr", None, "Issuable", "SH-ME-1"), ("EEE", None, "Issuable", "SH-PH-1"), ("Maths", None, "Issuable", "SH-CE-1"),
    ("S&H", None, "Issuable", "SH-CE-1"), ("Civil", None, "Issuable", "SH-CE-1"), ("English", None, "Issuable", "SH-REF-1"),
    ("CSE", "005.1", "Reference", "SH-REF-1"), ("Nope", None, "Issuable", "SH-REF-1"),
])
def test_default_section(dept, call, rtype, expected):
    assert default_section(dept, call, rtype) == expected


def test_normalize_call_no():
    assert normalize_call_no("621.3 tor") == ("621.3 TOR", True)
    assert normalize_call_no("5.74") == ("5.74", True)
    assert normalize_call_no("QA76") == ("QA76", False)
    assert normalize_call_no(None) == (None, False)
    assert normalize_call_no("0") == (None, False)
    assert normalize_call_no("  ") == (None, False)


def test_build_documents(tmp_path):
    p = tmp_path / "c.xlsx"
    make_workbook(p)
    docs = build_documents(read_workbook(p), {"T2"})
    assert set(docs.copies) == {"LIB1:ACC-1", "LIB1:ACC-2", "LIB1:ACC-3", "LIB1:ACC-4"}
    t1 = docs.titles["T1"]
    assert t1["departments"] == ["ECE", "EEE"] and t1["primaryDept"] == "ECE"
    assert t1["hasContent"] is False and docs.titles["T2"]["hasContent"] is True
    assert t1["callNoClean"] == "005.1 COR" and t1["callNoValid"] is True
    assert docs.copies["LIB1:ACC-3"]["resourceType"] == "reference"
    assert docs.copies["LIB1:ACC-3"]["shelfId"] == "SH-REF-1"
    assert docs.copies["LIB1:ACC-3"]["availDept"] == "ece"  # slug of the TITLE's primary dept
    assert docs.copies["LIB1:ACC-1"]["dataFlags"] == ["missing_isbn", "missing_price"]
    assert docs.copies["LIB1:ACC-1"]["status"] == "on_shelf" and docs.copies["LIB1:ACC-1"]["loc"] is None
    assert docs.copies["LIB1:ACC-1"]["category"] == "Electronics"
    assert docs.availability["ece"]["counts"] == {"T1": 2}
    assert docs.availability["mech"]["counts"] == {"T2": 1}
    assert docs.max_acc_no == 4
    assert docs.summary()["copies"] == 4 and docs.summary()["reference"] == 1


def test_deterministic(tmp_path):
    p = tmp_path / "c.xlsx"
    make_workbook(p)
    a = build_documents(read_workbook(p), set())
    b = build_documents(read_workbook(p), set())
    dump = lambda d: json.dumps([d.titles, d.copies, d.availability], sort_keys=True)
    assert dump(a) == dump(b)


@pytest.mark.skipif(not REAL.exists(), reason="real workbook not present")
def test_real_workbook():
    docs = build_documents(read_workbook(REAL), set())
    assert len(docs.titles) == 4223 and len(docs.copies) == 22840
    assert sum(1 for c in docs.copies.values() if c["resourceType"] == "reference") == 680
    assert docs.max_acc_no == 22920
    assert {c["shelfId"] for c in docs.copies.values()} <= {
        "SH-CS-1", "SH-CS-2", "SH-EC-1", "SH-ME-1", "SH-PH-1", "SH-CE-1", "SH-REF-1"}
    assert len(docs.availability) == 18
