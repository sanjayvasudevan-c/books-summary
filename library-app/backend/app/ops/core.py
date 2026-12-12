"""Pure rules for renewals and reminders. No IO: callers pass loans, dates and config."""
from __future__ import annotations

from dataclasses import dataclass, fields
from datetime import date, datetime, timedelta, timezone

IST = timezone(timedelta(hours=5, minutes=30))


@dataclass(frozen=True)
class OpsRules:
    loanDays: int = 14
    renewalDays: int = 14
    maxRenewals: int = 1
    reminderLeadDays: int = 1
    overdueRepeatDays: int = 3
    overdueMaxNotices: int = 5

    @classmethod
    def from_doc(cls, doc: dict | None) -> "OpsRules":
        known = {f.name: f.type for f in fields(cls)}
        return cls(**{k: int(v) for k, v in (doc or {}).items() if k in known and isinstance(v, (int, float)) and v >= 0})


class RenewError(Exception):
    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


def ist_today(now: datetime) -> date:
    return now.astimezone(IST).date()


def format_due(d: date) -> str:
    """Matches the app's stored display string, e.g. 'Dec 24, 2026'."""
    return d.strftime("%b %d, %Y")


def loan_due(loan: dict) -> date | None:
    """Due date from `dueAt` (YYYY-MM-DD) or, for older loans, the display string in `dueDate`."""
    raw = loan.get("dueAt")
    if isinstance(raw, str):
        try:
            return date.fromisoformat(raw[:10])
        except ValueError:
            pass
    shown = loan.get("dueDate")
    if isinstance(shown, str):
        try:
            return datetime.strptime(shown, "%b %d, %Y").date()
        except ValueError:
            return None
    return None


def plan_renewal(loan: dict, uid: str, today: date, rules: OpsRules, other_pending_borrow: bool) -> dict:
    """Fields to write for a self-service renewal, or RenewError. One renewal, never once overdue."""
    if loan.get("studentUid") != uid:
        raise RenewError("not_your_loan")
    if loan.get("status") != "active":
        raise RenewError("not_active")
    if int(loan.get("renewals", 0)) >= rules.maxRenewals:
        raise RenewError("already_renewed")
    due = loan_due(loan)
    if due is None:
        raise RenewError("no_due_date")
    if due < today:
        raise RenewError("overdue")
    if other_pending_borrow:
        raise RenewError("requested_by_other")
    new_due = due + timedelta(days=rules.renewalDays)
    return {
        "dueAt": new_due.isoformat(),
        "dueDate": format_due(new_due),
        "renewals": int(loan.get("renewals", 0)) + 1,
        "reminderSentAt": None,
        "overdueNotifiedAt": None,
        "overdueNotifyCount": 0,
    }


def due_reminders(loans: list[dict], today: date, rules: OpsRules) -> list[dict]:
    """Active loans due within the lead window (including a missed earlier day) not yet reminded."""
    out = []
    for loan in loans:
        due = loan_due(loan)
        if loan.get("status") != "active" or due is None or loan.get("reminderSentAt"):
            continue
        if today <= due <= today + timedelta(days=rules.reminderLeadDays):
            out.append(loan)
    return out


def overdue_alerts(loans: list[dict], today: date, rules: OpsRules) -> list[tuple[dict, bool]]:
    """(loan, send_email) for active overdue loans: first notice at once (with email), then every N days, capped."""
    out = []
    for loan in loans:
        due = loan_due(loan)
        if loan.get("status") != "active" or due is None or due >= today:
            continue
        count = int(loan.get("overdueNotifyCount", 0))
        if count >= rules.overdueMaxNotices:
            continue
        last = loan.get("overdueNotifiedAt")
        if last:
            try:
                last_day = date.fromisoformat(str(last)[:10])
            except ValueError:
                last_day = None
            if last_day and (today - last_day).days < rules.overdueRepeatDays:
                continue
        out.append((loan, count == 0))
    return out
