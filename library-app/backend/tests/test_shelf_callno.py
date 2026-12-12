import json
import pathlib
import random

from app.shelf.callno import call_key, call_number, compare_call, normalize

FIX = json.loads((pathlib.Path(__file__).resolve().parents[2] / "seed/fixtures/callno-parity.json").read_text())


def test_normalize_fixture():
    for raw, clean, valid in FIX["normalize"]:
        assert normalize(raw) == (clean, valid), raw


def test_keys_fixture():
    for clean, key in FIX["keys"]:
        got = call_key(clean)
        assert (list(got) if got else None) == key, clean


def test_numbers_fixture():
    for clean, n in FIX["numbers"]:
        assert call_number(clean) == n


def test_sorted_fixture_after_shuffle():
    items = list(FIX["sorted"])
    random.Random(7).shuffle(items)
    from functools import cmp_to_key
    assert sorted(items, key=cmp_to_key(compare_call)) == FIX["sorted"]
