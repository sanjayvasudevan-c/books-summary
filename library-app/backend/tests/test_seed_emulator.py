import importlib.util
import pathlib
import types

import pytest

PATH = pathlib.Path(__file__).resolve().parents[1] / "scripts" / "seed_emulator.py"


def load():
    spec = importlib.util.spec_from_file_location("seed_emulator", PATH)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


class FakeAuth:
    class UserNotFoundError(Exception):
        pass

    def __init__(self):
        self.users, self.claims = {}, {}

    def get_user_by_email(self, email):
        if email not in self.users:
            raise self.UserNotFoundError()
        return self.users[email]

    def create_user(self, **kw):
        u = types.SimpleNamespace(uid=kw["uid"], email=kw["email"])
        self.users[kw["email"]] = u
        self.created = getattr(self, "created", []) + [kw]
        return u

    def update_user(self, uid, **kw):
        pass

    def set_custom_user_claims(self, uid, claims):
        self.claims[uid] = claims


class FakeDb:
    def __init__(self):
        self.docs = {}

    def set(self, col, doc_id, data):
        self.docs[(col, doc_id)] = data


def test_refuses_without_emulator_env(monkeypatch):
    m = load()
    monkeypatch.delenv("FIRESTORE_EMULATOR_HOST", raising=False)
    monkeypatch.delenv("FIREBASE_AUTH_EMULATOR_HOST", raising=False)
    with pytest.raises(SystemExit):
        m.require_emulator()


def test_parses_accounts_from_devAccounts_ts():
    accts = load().parse_dev_accounts()
    emails = {a["email"] for a in accts}
    assert {"raghu@college.edu", "librarian@college.edu"} <= emails
    assert [a["role"] for a in accts if a["email"] == "librarian@college.edu"] == ["admin"]


def test_seed_creates_verified_users_with_claim_only_for_admin_and_student_profiles():
    m, a, db = load(), FakeAuth(), FakeDb()
    m.seed(a, db, m.parse_dev_accounts(), [])
    assert all(k["email_verified"] is True for k in a.created)
    admin = next(u for e, u in a.users.items() if e == "librarian@college.edu")
    assert a.claims[admin.uid] == {"role": "admin"}
    student = a.users["raghu@college.edu"]
    assert a.claims[student.uid] == {}
    assert all(d["role"] == "student" for (c, _), d in db.docs.items() if c == "users")


def test_seed_is_idempotent():
    m, a, db = load(), FakeAuth(), FakeDb()
    accts = m.parse_dev_accounts()
    m.seed(a, db, accts, [])
    n = len(a.created)
    m.seed(a, db, accts, [])
    assert len(a.created) == n


def test_books_split_owner_history_into_custody():
    m, a, db = load(), FakeAuth(), FakeDb()
    books = [{"id": "LIB1:CS01-1", "title": "T", "status": "borrowed", "currentOwner": {"studentId": "S"}, "history": [{"loanId": "L"}]}]
    m.seed(a, db, [], books)
    assert "currentOwner" not in db.docs[("books", "LIB1:CS01-1")]
    assert "history" not in db.docs[("books", "LIB1:CS01-1")]
    c = db.docs[("bookCustody", "LIB1:CS01-1")]
    assert c["currentOwner"] == {"studentId": "S"} and c["history"] == [{"loanId": "L"}] and c["uid"] is None
