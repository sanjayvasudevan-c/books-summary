from datetime import date, datetime, timezone

from app.cms.store import MemoryStore
from app.ops.service import run_nightly_stats
from app.ops.stats import compute_stats, leaderboard, level_for

TODAY = date(2026, 12, 12)  # Saturday, ISO week 50


def ret(i, out, back, cat="CSE"):
    return {"loanId": f"L{i}", "status": "returned", "issueDate": out, "returnedDate": back, "category": cat, "studentUid": "u1"}


def test_levels():
    assert [level_for(x) for x in (0, 99, 100, 282, 283)] == [1, 1, 2, 2, 3]


def test_xp_needs_two_days_and_caps_per_week():
    quick = ret(1, "2026-12-07", "2026-12-08")               # 1 day: no XP
    ok = [ret(i, "2026-12-01", "2026-12-08") for i in range(2, 22)]  # 20 returns in one week: capped at 300
    s = compute_stats([quick] + ok, TODAY)
    assert s["xp"] == 300 and s["level"] == 3
    assert compute_stats([quick], TODAY)["xp"] == 0


def test_streak_counts_back_and_breaks_on_gap():
    wk = lambda d: ret(1, d, d)
    loans = [wk("2026-12-09"), wk("2026-12-02"), wk("2026-11-25"), wk("2026-11-11")]  # W50, W49, W48, gap, W46
    assert compute_stats(loans, TODAY)["weekStreak"] == 3
    # current week empty but last week active: streak continues from last week
    assert compute_stats([wk("2026-12-02"), wk("2026-11-25")], date(2026, 12, 7))["weekStreak"] == 2
    assert compute_stats([wk("2026-10-01")], TODAY)["weekStreak"] == 0


def test_badges_recap_and_month():
    loans = [ret(i, "2026-11-20", "2026-12-0%d" % (i % 9 + 1), cat) for i, cat in enumerate(["A", "B", "C", "D", "E"], 1)]
    s = compute_stats(loans, TODAY)
    ids = {b["id"] for b in s["badges"]}
    assert {"first-borrow", "five-books", "explorer", "polyglot"} <= ids and "ten-books" not in ids
    assert s["monthReturned"] == 5 and s["totalReturned"] == 5
    assert set(s["topCategories"]) <= {"A", "B", "C", "D", "E"}
    s2 = compute_stats([ret(1, "2026-11-30", "2026-12-03")], TODAY)  # returned in W49 = last week
    assert s2["recap"] == {"week": "2026-W49", "books": 1, "xp": 20}


def test_leaderboard_order_and_cap():
    es = [{"uid": str(i), "name": f"n{i}", "dept": "", "count": 1, "xp": i} for i in range(30)]
    top = leaderboard(es)
    assert len(top) == 20 and top[0]["xp"] == 29
    tie = leaderboard([{"uid": "a", "name": "b", "dept": "", "count": 2, "xp": 5}, {"uid": "b", "name": "a", "dept": "", "count": 2, "xp": 5}])
    assert [e["name"] for e in tie] == ["a", "b"]


def test_nightly_writes_stats_and_only_opted_in_board():
    s = MemoryStore()
    for uid, opt in (("u1", True), ("u2", False)):
        s.set("loans", f"{uid}-1", {**ret(1, "2026-12-01", "2026-12-08"), "studentUid": uid, "loanId": f"{uid}-1"})
        s.set("users", uid, {"name": uid.upper(), "department": "CSE"})
        s.set(f"users/{uid}/private", "prefs", {"leaderboardOptIn": opt})
    s.set("loans", "legacy", {"loanId": "legacy", "status": "returned"})  # no studentUid: ignored
    now = datetime(2026, 12, 12, 20, 30, tzinfo=timezone.utc)
    assert run_nightly_stats(s, now) == {"students": 2, "leaderboardEntries": 1}
    assert s.get("userStats", "u2")["xp"] == 20
    board = s.get("leaderboards", "month-2026-12")["entries"]
    assert [e["name"] for e in board] == ["U1"]
    assert set(board[0]) == {"name", "dept", "count", "xp"}  # no uid: nothing links the entry to an account
    run_nightly_stats(s, now)  # rerun: same result
    assert s.get("userStats", "u1")["xp"] == 20
