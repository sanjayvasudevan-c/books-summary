import importlib.util
import pathlib

import pytest

PATH = pathlib.Path(__file__).resolve().parents[2] / "functions" / "domain.py"


def load():
    spec = importlib.util.spec_from_file_location("fn_domain", PATH)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


@pytest.mark.parametrize("email", ["a@college.edu", "A@College.EDU"])
def test_accepts_college_email(email):
    load().check_signup(email, "college.edu")


@pytest.mark.parametrize("email", [None, "", "a@gmail.com", "a@college.edu.evil.com", "a@notcollege.edu", "a@b@college.edu", "college.edu"])
def test_rejects_others(email):
    with pytest.raises(PermissionError):
        load().check_signup(email, "college.edu")


def test_empty_domain_rejects_everyone():
    with pytest.raises(PermissionError):
        load().check_signup("a@college.edu", "")
