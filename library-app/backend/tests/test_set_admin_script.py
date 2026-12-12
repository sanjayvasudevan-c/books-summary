import importlib.util
import pathlib
import sys

import pytest

from tests.test_roles import fake

PATH = pathlib.Path(__file__).resolve().parents[1] / "scripts" / "set_admin.py"


def load():
    spec = importlib.util.spec_from_file_location("set_admin", PATH)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_dry_run_prints_plan_and_changes_nothing(capsys):
    a = fake()
    code = load().run(["--email", "stu@college.edu", "--dry-run"], auth_mod=a, domain="college.edu")
    assert code == 0
    assert a.claims_set == {}
    assert "DRY RUN" in capsys.readouterr().out


def test_grants_admin_claim_by_email(capsys):
    a = fake()
    assert load().run(["--email", "stu@college.edu"], auth_mod=a, domain="college.edu") == 0
    assert a.claims_set["s1"]["role"] == "admin"


def test_failure_exit_code_and_no_traceback(capsys):
    a = fake()
    assert load().run(["--email", "out@evil.com"], auth_mod=a, domain="college.edu") == 2
    assert "evil.com" in capsys.readouterr().err
    assert a.claims_set == {}


def test_requires_domain_setting(capsys):
    assert load().run(["--email", "stu@college.edu"], auth_mod=fake(), domain="") == 2
