import copy

from app.shelf.model_job import fold_events, range_suggestions

NOW = "2026-12-12T00:00:00.000Z"


def ev(at, dept="CSE", shelf="SH-CS-1", bay=3, reason="reshelve", accepted=True, call="621.381", **kw):
    e = {"copyId": "LIB1:ACC-1", "dept": dept, "to": {"shelfId": shelf, "bay": bay, "row": 1}, "reason": reason,
         "accepted": accepted, "callNo": call, "at": at}
    e.update(kw)
    return e


def test_fold_events_adds_counts_ignores_seed_and_old_events_and_is_idempotent():
    state = {"counts": {"CSE": {"SH-CS-1:B3": 5}}, "processedUntil": "2026-12-01T00:00:00.000Z"}
    events = [
        ev("2026-11-30T00:00:00.000Z"),                      # older than processedUntil
        ev("2026-12-02T00:00:00.000Z"),                      # counted
        ev("2026-12-03T00:00:00.000Z", bay=4),               # counted
        ev("2026-12-04T00:00:00.000Z", reason="seed"),       # seed ignored
        ev("2026-12-05T00:00:00.000Z", dept=None),           # no dept ignored
    ]
    out = fold_events(state, events)
    assert out["counts"] == {"CSE": {"SH-CS-1:B3": 6, "SH-CS-1:B4": 1}}
    assert out["processedUntil"] == "2026-12-05T00:00:00.000Z"
    assert fold_events(out, events) == out
    assert state["counts"]["CSE"] == {"SH-CS-1:B3": 5}  # input not mutated


def test_fold_events_dept_is_upper_cased_and_empty_state_works():
    out = fold_events({}, [ev("2026-12-02T00:00:00.000Z", dept="cse")])
    assert out["counts"] == {"CSE": {"SH-CS-1:B3": 1}}


RULES = {"v": 1, "callRanges": [
    {"shelfId": "SH-CS-1", "bay": 2, "from": "621.30", "to": "621.50"},
    {"shelfId": "SH-CS-1", "bay": 3, "from": "621.60", "to": "621.90"}]}


def over(day, bay=6, call="621.381", **kw):
    return ev(f"2026-12-{day:02d}T00:00:00.000Z", bay=bay, accepted=False, call=call, **kw)


def test_range_suggestions_needs_three_overrides_in_30_days_and_groups_by_target_bay():
    events = [over(1), over(2), over(3)]
    out = range_suggestions(events, RULES, NOW)
    assert len(out) == 1
    s = out[0]
    assert s["rangeIndex"] == 0 and s["count"] == 3
    assert s["from"] == {"shelfId": "SH-CS-1", "bay": 2, "fromCall": "621.30", "toCall": "621.50"}
    assert s["to"] == {"shelfId": "SH-CS-1", "bay": 6}
    assert s["text"] == "Update range 621.30-621.50 to Bay 6?"
    assert range_suggestions([over(1), over(2)], RULES, NOW) == []


def test_range_suggestions_ignores_accepted_older_and_same_bay_and_out_of_range():
    events = [over(1), over(2), ev("2026-12-03T00:00:00.000Z", bay=6, accepted=True, call="621.381"),
              over(3, bay=2),                      # lands in the range's own bay
              over(4, call="700.1"),               # no range contains it
              ev("2026-10-01T00:00:00.000Z", bay=6, accepted=False, call="621.381")]  # older than 30 days
    assert range_suggestions(events, RULES, NOW) == []


def test_range_suggestions_ids_are_deterministic_and_rules_are_never_mutated():
    rules = copy.deepcopy(RULES)
    a = range_suggestions([over(1), over(2), over(3)], rules, NOW)
    b = range_suggestions([over(3), over(2), over(1)], rules, NOW)
    assert a[0]["id"] == b[0]["id"] and a[0]["id"]
    assert rules == RULES
    assert range_suggestions([over(1, bay=7), over(2, bay=7), over(3, bay=7), over(4), over(5), over(6)], RULES, NOW)[0]["count"] == 3
