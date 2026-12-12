import collections

import pytest

from app.shelf.config import ShelfCfg, ShelfConfig
from app.shelf.placement import plan_placement


def mk_cfg(bays=3, rows=2, cap=5, fill=0.8, bank=None, ref_policy="ref_shelf"):
    shelves = [
        ShelfCfg("S1", "Shelf 1", 1, "S1", ["AAA"], bays, rows, cap),
        ShelfCfg("S2", "Shelf 2", 2, "S2", ["BBB"], bays, rows, cap),
        ShelfCfg("REF", "Ref", 3, "REF", ["GEN"], bays, rows, cap),
    ]
    return ShelfConfig(shelves=shelves, dept_default={"AAA": ["S1"], "BBB": ["S2"], "SPL": ["S1", "S2"], "GEN": ["REF"]},
                       reference_policy=ref_policy, reference_shelf="REF", reference_row=1, fill_target=fill, near_full=0.9,
                       bulk_copy_threshold=8, textbook_bank=bank or {"enabled": False, "shelfId": None})


def build(specs):
    """specs: list of (titleId, call, dept, n_copies, rtype)."""
    copies, titles, acc = [], {}, 0
    for tid, call, dept, n, rtype in specs:
        titles[tid] = {"id": tid, "title": f"Title {tid}", "callNoClean": call, "primaryDept": dept, "copyCount": n}
        for _ in range(n):
            acc += 1
            copies.append({"id": f"LIB1:ACC-{acc}", "accNo": acc, "titleId": tid, "title": f"Title {tid}", "department": dept,
                           "callNo": call, "resourceType": rtype})
    return copies, titles


def by_title(plan):
    out = collections.defaultdict(list)
    for r in plan.rows:
        out[r.title_id].append(r)
    return out


def test_fills_sections_in_call_number_order_bay_then_row():
    copies, titles = build([("T3", "300", "AAA", 4, "issuable"), ("T1", "100", "AAA", 4, "issuable"), ("T2", "200", "AAA", 4, "issuable")])
    plan = plan_placement(copies, titles, mk_cfg())
    pos = {r.title_id: (r.shelf_id, r.bay, r.row) for r in plan.rows}
    assert pos["T1"] == ("S1", 1, 1) and pos["T2"] == ("S1", 1, 2) and pos["T3"] == ("S1", 2, 1)
    order = sorted(pos, key=lambda t: pos[t])
    assert order == ["T1", "T2", "T3"]


def test_title_copies_stay_in_one_slot_with_a_gap_rather_than_split():
    # slot target = floor(5*0.8) = 4: A has 3 copies, B has 3 -> B moves to the next slot (gap), never split
    copies, titles = build([("A", "100", "AAA", 3, "issuable"), ("B", "200", "AAA", 3, "issuable")])
    plan = plan_placement(copies, titles, mk_cfg())
    slots = {t: {(r.bay, r.row) for r in rows} for t, rows in by_title(plan).items()}
    assert slots["A"] == {(1, 1)} and slots["B"] == {(1, 2)}


def test_title_larger_than_a_slot_is_split_across_consecutive_slots_and_flagged():
    copies, titles = build([("BIG", "100", "AAA", 6, "issuable"), ("HUGE", "200", "AAA", 9, "issuable")])
    plan = plan_placement(copies, titles, mk_cfg())
    big = by_title(plan)["BIG"]
    assert {(r.bay, r.row) for r in big} == {(1, 1), (1, 2)} and all("SPLIT" in r.flags for r in big)
    huge = by_title(plan)["HUGE"]
    assert all("BULK" in r.flags for r in huge)
    assert sorted({(r.bay, r.row) for r in huge}) == [(2, 1), (2, 2), (3, 1)]


def test_invalid_and_missing_call_numbers_sort_after_valid_by_title():
    copies, titles = build([("Z", None, "AAA", 4, "issuable"), ("Y", "QA76", "AAA", 4, "issuable"), ("X", "900", "AAA", 4, "issuable")])
    titles["Z"]["title"] = "Alpha"
    titles["Y"]["title"] = "Beta"
    for c in copies:
        c["title"] = titles[c["titleId"]]["title"]
    plan = plan_placement(copies, titles, mk_cfg())
    pos = {r.title_id: (r.bay, r.row) for r in plan.rows}
    assert pos["X"] < pos["Z"] < pos["Y"]
    assert "NOCALL" in [f for r in plan.rows if r.title_id == "Z" for f in r.flags]


def test_two_section_department_splits_at_the_median_and_no_call_goes_second():
    copies, titles = build([("T1", "100", "SPL", 1, "issuable"), ("T2", "200", "SPL", 1, "issuable"), ("T3", "300", "SPL", 1, "issuable"),
                            ("T4", "400", "SPL", 1, "issuable"), ("T5", None, "SPL", 1, "issuable")])
    plan = plan_placement(copies, titles, mk_cfg())
    sec = {r.title_id: r.shelf_id for r in plan.rows}
    assert sec == {"T1": "S1", "T2": "S1", "T3": "S2", "T4": "S2", "T5": "S2"}
    assert plan.cse_split == {"SPL": 200.0}


def test_reference_copies_go_to_the_reference_shelf():
    copies, titles = build([("R1", "100", "AAA", 2, "reference"), ("T1", "100", "AAA", 1, "issuable")])
    plan = plan_placement(copies, titles, mk_cfg())
    assert {r.shelf_id for r in by_title(plan)["R1"]} == {"REF"}
    assert "REF" in by_title(plan)["R1"][0].flags


def test_section_over_target_spills_its_tail_to_nearest_section_with_room():
    # S1 target = 3 bays*2 rows*4 = 24; 7 titles of 4 copies = 28 -> tail unit spills (4 copies) to S2
    copies, titles = build([(f"T{i}", f"{100 + i}", "AAA", 4, "issuable") for i in range(7)])
    plan = plan_placement(copies, titles, mk_cfg())
    spilled = [r for r in plan.rows if "SPILL" in r.flags]
    assert len(spilled) == 4 and {r.shelf_id for r in spilled} == {"S2"} and {r.title_id for r in spilled} == {"T6"}
    for sh in plan.summary.values():
        assert sh["copies"] <= sh["target"]
    assert plan.summary["S1"]["spilledOut"] == 4 and plan.summary["S2"]["spilledIn"] == 4
    assert plan.summary["S1"]["suggestedBays"] == 4


def test_when_every_section_is_at_target_overflow_uses_hard_capacity():
    # 3 sections x 24 target = 72; hard cap 90. 80 copies in S1 only.
    copies, titles = build([(f"T{i}", f"{100 + i}", "AAA", 4, "issuable") for i in range(20)])
    plan = plan_placement(copies, titles, mk_cfg())
    assert len(plan.rows) == 80 and not plan.unplaced
    assert any("OVERFLOW" in r.flags for r in plan.rows)
    assert all(sh["copies"] <= sh["hardCap"] for sh in plan.summary.values())


def test_library_truly_full_reports_unplaced_with_reason():
    copies, titles = build([(f"T{i}", f"{100 + i}", "AAA", 5, "issuable") for i in range(20)])  # 100 > 3*30=90
    plan = plan_placement(copies, titles, mk_cfg())
    assert len(plan.unplaced) > 0 and plan.unplaced[0]["reason"] == "no free slot"
    assert len(plan.rows) + len(plan.unplaced) == 100


def test_textbook_bank_flag_routes_bulk_titles_to_the_bank_shelf():
    copies, titles = build([("BULK", "100", "AAA", 9, "issuable"), ("T1", "200", "AAA", 1, "issuable")])
    plan = plan_placement(copies, titles, mk_cfg(bank={"enabled": True, "shelfId": "S2"}))
    assert {r.shelf_id for r in by_title(plan)["BULK"]} == {"S2"}
    assert {r.shelf_id for r in by_title(plan)["T1"]} == {"S1"}


def test_unknown_department_goes_to_reference_shelf_with_flag():
    copies, titles = build([("T1", "100", "WAT", 1, "issuable")])
    plan = plan_placement(copies, titles, mk_cfg())
    assert plan.rows[0].shelf_id == "REF" and "UNKNOWN_DEPT" in plan.rows[0].flags


def test_call_ranges_are_first_and_last_call_number_per_bay_never_inverted():
    copies, titles = build([("T1", "005.133 DOW", "AAA", 4, "issuable"), ("T2", "005.7585 CAR", "AAA", 4, "issuable"), ("T3", "620.82", "AAA", 4, "issuable")])
    plan = plan_placement(copies, titles, mk_cfg())
    r = {(x["shelfId"], x["bay"]): x for x in plan.call_ranges}
    assert r[("S1", 1)] == {"shelfId": "S1", "bay": 1, "from": "005.133", "to": "005.7585"}
    assert r[("S1", 2)]["from"] == "620.82" == r[("S1", 2)]["to"]


def test_plan_is_deterministic():
    copies, titles = build([(f"T{i}", f"{500 - i}", "AAA", 3, "issuable") for i in range(12)])
    a = plan_placement(copies, titles, mk_cfg())
    b = plan_placement(list(reversed(copies)), titles, mk_cfg())
    assert [(r.copy_id, r.shelf_id, r.bay, r.row) for r in a.rows] == [(r.copy_id, r.shelf_id, r.bay, r.row) for r in b.rows]


def test_every_copy_lands_exactly_once():
    copies, titles = build([(f"T{i}", f"{100 + i}", "AAA" if i % 2 else "BBB", 1 + i % 5, "issuable") for i in range(25)])
    plan = plan_placement(copies, titles, mk_cfg())
    assert sorted(r.copy_id for r in plan.rows) == sorted(c["id"] for c in copies)


def test_gap_in_a_slot_is_filled_by_a_following_small_unit_without_splitting_titles():
    copies, titles = build([("A", "100", "AAA", 3, "issuable"), ("B", "200", "AAA", 3, "issuable"), ("C", "300", "AAA", 1, "issuable")])
    plan = plan_placement(copies, titles, mk_cfg())
    slots = {t: {(r.bay, r.row) for r in rows} for t, rows in by_title(plan).items()}
    assert slots == {"A": {(1, 1)}, "C": {(1, 1)}, "B": {(1, 2)}}
