"""Reading stats from loans only: XP, level, weekly streak, badges, last-week recap. Pure; no IO."""
from __future__ import annotations

from collections import Counter
from dataclasses import dataclass
from datetime import date, timedelta

WEEKLY_XP_CAP = 300
RETURN_XP = 20
MIN_HOLD_DAYS = 2
LEADERBOARD_SIZE = 20


def _d(v) -> date | None:
    try:
        return date.fromisoformat(str(v)[:10])
    except (TypeError, ValueError):
        return None


def week_key(d: date) -> str:
    y, w, _ = d.isocalendar()
    return f"{y}-W{w:02d}"


def week_start(d: date) -> date:
    return d - timedelta(days=d.weekday())


def level_for(xp: int) -> int:
    """Level n starts at 100 * (n-1)^1.5 XP (level 1 at 0)."""
    n = 1
    while xp >= 100 * (n ** 1.5):
        n += 1
    return n


@dataclass(frozen=True)
class Badge:
    id: str
    name: str


def compute_stats(loans: list[dict], today: date) -> dict:
    """Stats for one student from that student's loans. Returned loans held 2+ days earn XP, capped per ISO week."""
    returned = [l for l in loans if l.get("status") == "returned"]
    xp_by_week: Counter = Counter()
    kept = 0
    cats: Counter = Counter()
    for l in returned:
        out, back = _d(l.get("issueDate")), _d(l.get("returnedDate"))
        if not out or not back or (back - out).days < MIN_HOLD_DAYS:
            continue
        kept += 1
        xp_by_week[week_key(back)] += RETURN_XP
        if l.get("category"):
            cats[l["category"]] += 1
    xp = sum(min(v, WEEKLY_XP_CAP) for v in xp_by_week.values())

    active_weeks = set()
    for l in loans:
        for f in ("issueDate", "returnedDate"):
            d = _d(l.get(f))
            if d:
                active_weeks.add(week_key(d))
    streak, cur = 0, week_start(today)
    if week_key(cur) not in active_weeks:  # this week may not have started yet: count back from last week
        cur -= timedelta(days=7)
    while week_key(cur) in active_weeks:
        streak += 1
        cur -= timedelta(days=7)

    borrowed = len({l.get("loanId") for l in loans if l.get("loanId")})
    badges = [b for ok, b in [
        (borrowed >= 1, Badge("first-borrow", "First Borrow")),
        (kept >= 5, Badge("five-books", "Five Books")),
        (kept >= 10, Badge("ten-books", "Ten Books")),
        (len(cats) >= 3, Badge("explorer", "Explorer (3 subjects)")),
        (len(cats) >= 5, Badge("polyglot", "Polyglot (5 subjects)")),
        (streak >= 4, Badge("month-streak", "4-week streak")),
    ] if ok]

    last = week_key(week_start(today) - timedelta(days=7))
    last_books = sum(1 for l in returned if (b := _d(l.get("returnedDate"))) and week_key(b) == last)
    month = today.strftime("%Y-%m")
    month_returned = sum(1 for l in returned if (b := _d(l.get("returnedDate"))) and b.strftime("%Y-%m") == month)
    return {
        "xp": xp,
        "level": level_for(xp),
        "weekStreak": streak,
        "badges": [{"id": b.id, "name": b.name} for b in badges],
        "totalReturned": len(returned),
        "monthReturned": month_returned,
        "topCategories": [c for c, _ in cats.most_common(3)],
        "recap": {"week": last, "books": last_books, "xp": min(xp_by_week.get(last, 0), WEEKLY_XP_CAP)},
    }


def leaderboard(entries: list[dict]) -> list[dict]:
    """Top N opted-in students by monthly returns, then XP; ties broken by name for a stable order."""
    ranked = sorted(entries, key=lambda e: (-e["count"], -e["xp"], e["name"]))
    return ranked[:LEADERBOARD_SIZE]
