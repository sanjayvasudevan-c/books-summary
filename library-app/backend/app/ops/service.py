from __future__ import annotations

from datetime import datetime

from app.ops.core import (OpsRules, RenewError, due_reminders, format_due, ist_today, loan_due, overdue_alerts,
                          plan_renewal)
from app.ops.notify import Notifier


def load_rules(store) -> OpsRules:
    return OpsRules.from_doc(store.get("config", "rules"))


def renew_loan(store, notifier: Notifier, uid: str, loan_id: str, now: datetime) -> dict:
    """Renew once. Raises RenewError; returns the new due date."""
    loan = store.get("loans", loan_id)
    if loan is None:
        raise RenewError("not_found")
    rules, today = load_rules(store), ist_today(now)
    book_id = loan.get("bookId")
    pending = [
        r for r in store.list("activeRequests", where=[("bookId", "==", book_id), ("status", "==", "pending")])
        if r.get("type") == "borrow" and r.get("studentUid") != uid
    ]
    old_due = loan_due(loan)
    patch = plan_renewal(loan, uid, today, rules, bool(pending))
    store.set("loans", loan_id, patch, merge=True)
    store.set("books", book_id, {"unavailableUntil": patch["dueDate"]}, merge=True)
    if loan.get("requestId"):
        store.set("activeRequests", loan["requestId"], {"dueDate": patch["dueDate"]}, merge=True)
    book = store.get("books", book_id) or {}
    dept, tid = book.get("availDept"), book.get("titleId")
    if dept and tid and old_due:
        av = store.get("availability", dept) or {}
        if (av.get("backOn") or {}).get(tid) == old_due.isoformat():
            store.set("availability", dept, {"backOn": {**av["backOn"], tid: patch["dueAt"]}}, merge=True)
    store.set("auditLog", f"renew-{loan_id}-{patch['renewals']}", {
        "actorUid": uid, "action": "loan.renew", "target": loan_id, "at": now.isoformat(),
        "before": {"dueAt": old_due.isoformat() if old_due else None}, "after": {"dueAt": patch["dueAt"]},
    })
    notifier.send(uid, "renewed", "Loan renewed", f"\"{loan.get('bookTitle', 'Your book')}\" is now due {patch['dueDate']}.", loan_id, False)
    return {"dueAt": patch["dueAt"], "dueDate": patch["dueDate"], "renewals": patch["renewals"]}


def run_morning(store, notifier: Notifier, now: datetime) -> dict:
    """Due reminders and overdue alerts. Each loan is flagged after its notice, so a rerun sends nothing new."""
    rules, today = load_rules(store), ist_today(now)
    loans = store.list("loans", where=[("status", "==", "active")])
    sent_due = sent_over = 0
    for loan in due_reminders(loans, today, rules):
        uid = loan.get("studentUid")
        if not uid:
            continue
        due = loan_due(loan)
        notifier.send(uid, "due_soon", "Book due soon", f"\"{loan.get('bookTitle', 'Your book')}\" is due {format_due(due)}.", loan["loanId"], True)
        store.set("loans", loan["loanId"], {"reminderSentAt": now.isoformat()}, merge=True)
        sent_due += 1
    for loan, email in overdue_alerts(loans, today, rules):
        uid = loan.get("studentUid")
        if not uid:
            continue
        days = (today - loan_due(loan)).days
        notifier.send(uid, "overdue", "Book overdue", f"\"{loan.get('bookTitle', 'Your book')}\" is {days} day(s) overdue. Please return it.", loan["loanId"], email)
        store.set("loans", loan["loanId"], {"overdueNotifiedAt": now.isoformat(),
                                            "overdueNotifyCount": int(loan.get("overdueNotifyCount", 0)) + 1}, merge=True)
        sent_over += 1
    return {"dueSoon": sent_due, "overdue": sent_over}


def run_nightly_stats(store, now: datetime) -> dict:
    """Writes userStats/{uid} for every student with loans, and the monthly leaderboard of opted-in students."""
    from collections import defaultdict

    from app.ops.stats import compute_stats, leaderboard

    today = ist_today(now)
    by_uid: dict[str, list[dict]] = defaultdict(list)
    for loan in store.list("loans"):
        if loan.get("studentUid"):
            by_uid[loan["studentUid"]].append(loan)
    board = []
    for uid, loans in by_uid.items():
        stats = compute_stats(loans, today)
        store.set("userStats", uid, {**stats, "updatedAt": now.isoformat()})
        prefs = store.get(f"users/{uid}/private", "prefs") or {}
        if prefs.get("leaderboardOptIn") is True and stats["monthReturned"] > 0:
            user = store.get("users", uid) or {}
            board.append({"uid": uid, "name": user.get("name") or "Reader", "dept": user.get("department") or "",
                          "count": stats["monthReturned"], "xp": stats["xp"]})
    period = f"month-{today.strftime('%Y-%m')}"
    store.set("leaderboards", period, {"entries": leaderboard(board), "updatedAt": now.isoformat()})
    return {"students": len(by_uid), "leaderboardEntries": len(board)}
