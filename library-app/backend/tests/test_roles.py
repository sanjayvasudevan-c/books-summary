import inspect
import types

import pytest
from fastapi.testclient import TestClient

import app.api.v1.admin as admin_mod
import app.auth as auth_mod
import app.roles as roles
from main import create_app
from tests.conftest import make_settings

DOMAIN = "college.edu"


class NotFound(Exception):
    pass


class FakeAuth:
    """Stand-in for firebase_admin.auth with the handful of calls grant_role uses."""

    UserNotFoundError = NotFound

    def __init__(self, users):
        self.users = {u["uid"]: dict(u) for u in users}
        self.claims_set = {}
        self.revoked = []

    def _rec(self, u):
        return types.SimpleNamespace(
            uid=u["uid"], email=u.get("email"), email_verified=u.get("email_verified", True),
            custom_claims=u.get("claims"),
        )

    def get_user_by_email(self, email):
        for u in self.users.values():
            if (u.get("email") or "").lower() == email.lower():
                return self._rec(u)
        raise NotFound(email)

    def get_user(self, uid):
        if uid not in self.users:
            raise NotFound(uid)
        return self._rec(self.users[uid])

    def set_custom_user_claims(self, uid, claims):
        self.claims_set[uid] = claims
        self.users[uid]["claims"] = claims

    def revoke_refresh_tokens(self, uid):
        self.revoked.append(uid)


def fake(**kw):
    users = [
        {"uid": "a1", "email": "admin@college.edu", "claims": {"role": "admin"}},
        {"uid": "s1", "email": "stu@college.edu", "claims": {"foo": 1}},
        {"uid": "s2", "email": "unv@college.edu", "email_verified": False},
        {"uid": "x1", "email": "out@evil.com"},
    ]
    return FakeAuth(users)


# ---- grant_role ----


def test_grant_by_email_merges_existing_claims():
    a = fake()
    r = roles.grant_role(a, email="stu@college.edu", role="admin", domain=DOMAIN)
    assert a.claims_set["s1"] == {"foo": 1, "role": "admin"}
    assert a.revoked == ["s1"]
    assert r == {"uid": "s1", "email": "stu@college.edu", "role": "admin", "changed": True, "dry_run": False}


def test_grant_by_uid():
    a = fake()
    roles.grant_role(a, uid="s1", role="admin", domain=DOMAIN)
    assert a.claims_set["s1"]["role"] == "admin"


def test_dry_run_changes_nothing():
    a = fake()
    r = roles.grant_role(a, email="stu@college.edu", role="admin", domain=DOMAIN, dry_run=True)
    assert r["changed"] is True and r["dry_run"] is True
    assert a.claims_set == {} and a.revoked == []


def test_already_admin_is_a_noop():
    a = fake()
    r = roles.grant_role(a, email="admin@college.edu", role="admin", domain=DOMAIN)
    assert r["changed"] is False
    assert a.claims_set == {}


def test_student_role_removes_admin_claim_keeps_others():
    a = fake()
    a.users["a1"]["claims"] = {"role": "admin", "foo": 2}
    roles.grant_role(a, uid="a1", role="student", domain=DOMAIN)
    assert a.claims_set["a1"] == {"foo": 2}


@pytest.mark.parametrize("email", ["out@evil.com", "unv@college.edu"])
def test_refuses_off_domain_and_unverified(email):
    a = fake()
    with pytest.raises(roles.RoleError):
        roles.grant_role(a, email=email, role="admin", domain=DOMAIN)
    assert a.claims_set == {}


def test_unknown_user_raises_lookup():
    with pytest.raises(LookupError):
        roles.grant_role(fake(), email="nobody@college.edu", role="admin", domain=DOMAIN)


@pytest.mark.parametrize("kw", [{}, {"email": "a@college.edu", "uid": "a1"}])
def test_exactly_one_identifier(kw):
    with pytest.raises(roles.RoleError):
        roles.grant_role(fake(), role="admin", domain=DOMAIN, **kw)


def test_invalid_role_and_empty_domain_rejected():
    with pytest.raises(roles.RoleError):
        roles.grant_role(fake(), email="stu@college.edu", role="superuser", domain=DOMAIN)
    with pytest.raises(roles.RoleError):
        roles.grant_role(fake(), email="stu@college.edu", role="admin", domain="")


def test_roles_module_never_touches_firestore_profiles():
    src = inspect.getsource(roles)
    assert "firebase_admin" not in src and "collection(" not in src and ".set(" not in src


# ---- route ----

GOOD = {"uid": "a1", "email": "admin@college.edu", "email_verified": True}


@pytest.fixture
def routed(monkeypatch):
    a = fake()
    audit = []
    monkeypatch.setattr(admin_mod, "get_auth_module", lambda: a)
    monkeypatch.setattr(admin_mod, "write_audit", lambda entry: audit.append(entry))
    client = TestClient(create_app(make_settings()))

    def as_(claims):
        monkeypatch.setattr(auth_mod, "verify_firebase_token", lambda t: claims)
        return {"Authorization": "Bearer t"}

    return client, a, audit, as_


def test_route_requires_token(routed):
    client, *_ = routed
    assert client.post("/v1/admin/roles", json={"email": "stu@college.edu", "role": "admin"}).status_code == 401


def test_route_student_forbidden(routed):
    client, a, _, as_ = routed
    h = as_({**GOOD, "uid": "s1", "email": "stu@college.edu"})
    assert client.post("/v1/admin/roles", json={"email": "stu@college.edu", "role": "admin"}, headers=h).status_code == 403
    assert a.claims_set == {}


def test_route_admin_grants_and_audits(routed):
    client, a, audit, as_ = routed
    h = as_({**GOOD, "role": "admin"})
    r = client.post("/v1/admin/roles", json={"email": "stu@college.edu", "role": "admin"}, headers=h)
    assert r.status_code == 200 and r.json()["role"] == "admin"
    assert a.claims_set["s1"]["role"] == "admin"
    assert audit[0]["actorUid"] == "a1" and audit[0]["action"] == "role.set" and audit[0]["target"] == "s1"


def test_route_cannot_change_own_role(routed):
    client, a, _, as_ = routed
    h = as_({**GOOD, "role": "admin"})
    r = client.post("/v1/admin/roles", json={"uid": "a1", "role": "student"}, headers=h)
    assert r.status_code == 403 and r.json()["detail"] == "cannot_change_own_role"
    assert a.claims_set == {}


@pytest.mark.parametrize("body", [{"role": "admin"}, {"email": "stu@college.edu", "uid": "s1", "role": "admin"}, {"email": "stu@college.edu", "role": "root"}])
def test_route_bad_request(routed, body):
    client, _, _, as_ = routed
    h = as_({**GOOD, "role": "admin"})
    assert client.post("/v1/admin/roles", json=body, headers=h).status_code in (400, 422)


def test_route_unknown_user_404_and_off_domain_400(routed):
    client, _, _, as_ = routed
    h = as_({**GOOD, "role": "admin"})
    assert client.post("/v1/admin/roles", json={"email": "nobody@college.edu", "role": "admin"}, headers=h).status_code == 404
    assert client.post("/v1/admin/roles", json={"email": "out@evil.com", "role": "admin"}, headers=h).status_code == 400


# ---- V4: editor and club_owner ----


def test_editor_role_sets_claim_and_revokes():
    a = fake()
    r = roles.grant_role(a, email="stu@college.edu", role="editor", domain=DOMAIN)
    assert a.claims_set["s1"] == {"foo": 1, "role": "editor"} and a.revoked == ["s1"] and r["changed"] is True


def test_club_owner_needs_club_id_and_sets_both_claims():
    a = fake()
    with pytest.raises(roles.RoleError):
        roles.grant_role(a, email="stu@college.edu", role="club_owner", domain=DOMAIN)
    r = roles.grant_role(a, email="stu@college.edu", role="club_owner", domain=DOMAIN, club_id="tech-circle")
    assert a.claims_set["s1"] == {"foo": 1, "role": "club_owner", "clubId": "tech-circle"} and r["clubId"] == "tech-circle"


def test_club_owner_back_to_student_removes_both():
    a = fake()
    a.users["s1"]["claims"] = {"role": "club_owner", "clubId": "c1", "foo": 1}
    roles.grant_role(a, uid="s1", role="student", domain=DOMAIN)
    assert a.claims_set["s1"] == {"foo": 1}


def test_admin_with_club_id_rejected_and_club_change_counts_as_change():
    a = fake()
    with pytest.raises(roles.RoleError):
        roles.grant_role(a, uid="s1", role="admin", domain=DOMAIN, club_id="c1")
    a.users["s1"]["claims"] = {"role": "club_owner", "clubId": "c1"}
    r = roles.grant_role(a, uid="s1", role="club_owner", domain=DOMAIN, club_id="c2")
    assert r["changed"] is True and a.claims_set["s1"]["clubId"] == "c2"


def test_route_editor_forbidden_and_owner_grant_audited(routed):
    client, a, audit, as_ = routed
    h = as_({**GOOD, "uid": "e1", "role": "editor"})
    assert client.post("/v1/admin/roles", json={"email": "stu@college.edu", "role": "editor"}, headers=h).status_code == 403
    h = as_({**GOOD, "role": "admin"})
    r = client.post("/v1/admin/roles", json={"email": "stu@college.edu", "role": "club_owner", "clubId": "c1"}, headers=h)
    assert r.status_code == 200 and r.json()["clubId"] == "c1"
    assert "club=c1" in audit[-1]["summary"]
    r = client.post("/v1/admin/roles", json={"email": "stu@college.edu", "role": "club_owner"}, headers=h)
    assert r.status_code == 400
