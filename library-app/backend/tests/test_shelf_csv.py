import pytest

from app.shelf.csvio import COLUMNS, read_csv, validate_rows, write_csv
from app.shelf.placement import PlacedCopy
from tests.test_shelf_placement import mk_cfg


def row(acc, shelf="S1", bay=1, rowno=1, flags=()):
    return PlacedCopy(acc, f"LIB1:ACC-{acc}", "T1", "Title, with comma", "AAA", "005.1", shelf, bay, rowno, "seed", list(flags))


COPIES = {f"LIB1:ACC-{i}": {"id": f"LIB1:ACC-{i}", "accNo": i, "resourceType": "reference" if i == 9 else "issuable"} for i in range(1, 12)}


def test_round_trip(tmp_path):
    p = tmp_path / "p.csv"
    write_csv([row(1, flags=["BULK", "SPILL"]), row(2, bay=2)], p)
    assert p.read_text().splitlines()[0] == ",".join(COLUMNS)
    got = read_csv(p)
    assert got[0]["flags"] == "BULK;SPILL" and got[0]["title"] == "Title, with comma" and got[1]["bay"] == "2"


def test_bom_crlf_blank_lines_and_excel_floats(tmp_path):
    p = tmp_path / "e.csv"
    p.write_bytes(("﻿AccNo,CopyId,TitleId,Title,Dept,CallNo,ShelfId,Bay,Row,Rule,Flags\r\n"
                   "1,LIB1:ACC-1,T1,x,AAA,5,S1,3.0,2.0,seed,\r\n\r\n,,,,,,,,,,\r\n").encode("utf-8"))
    rows = read_csv(p)
    assert len(rows) == 1
    res = validate_rows(rows, mk_cfg(), COPIES)
    assert res.accepted[0]["bay"] == 3 and res.accepted[0]["row"] == 2 and not res.rejected


def reasons(res):
    return {r["accNo"]: r["reason"] for r in res.rejected}


def mk(acc, shelf="S1", bay=1, r=1, copy=None):
    return {"accno": str(acc), "copyid": copy or f"LIB1:ACC-{acc}", "shelfid": shelf, "bay": str(bay), "row": str(r), "flags": ""}


def test_each_rejection_reason_and_valid_rows_survive():
    cfg = mk_cfg()  # cap 5 per slot
    rows = [mk(i, bay=1, r=1) for i in range(1, 7)]  # 6 rows into a cap-5 slot -> 6th over capacity
    rows += [mk(7, copy="LIB1:ACC-999"), mk(2, bay=2), mk(8, bay=9), mk(10, shelf="NOPE"), mk(9, shelf="S1"), mk(11, bay="x")]
    rows[-1]["bay"] = "x"
    res = validate_rows(rows, cfg, COPIES)
    got = reasons(res)
    assert got[6] == "slot over capacity"
    assert got[7] == "unknown copy"
    assert got[8] == "slot outside geometry" and got[10] == "slot outside geometry"
    assert got[9] == "reference copy outside reference area"
    assert got[11] == "bad number"
    assert any(r["reason"] == "duplicate accNo" and r["accNo"] == 2 for r in res.rejected)
    assert [a["accNo"] for a in res.accepted] == [1, 2, 3, 4, 5]
    assert res.overflow_slots == ["S1:B1:R1"]


def test_moved_count_against_current():
    cfg = mk_cfg()
    cur = {"LIB1:ACC-1": ("S1", 1, 1), "LIB1:ACC-2": ("S1", 1, 1)}
    res = validate_rows([mk(1), mk(2, bay=2)], cfg, COPIES, cur)
    assert res.moved == 1
