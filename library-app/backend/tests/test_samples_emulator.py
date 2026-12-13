"""The whole sample loader against the Firestore emulator: real catalog, placement, content, loans, then clear. Run via npm run test:import:emulator."""
import os
import urllib.request

import pytest

from app.cms.firestore_store import FirestoreStore
from app.packs.publisher import MemoryPackStorage, Publisher
from app.samples.clear import clear_samples
from app.samples.steps import StepContext, run_step

pytestmark = [pytest.mark.emulator,
              pytest.mark.skipif(not os.environ.get("FIRESTORE_EMULATOR_HOST"), reason="needs Firestore emulator")]


def wipe():
    host = os.environ["FIRESTORE_EMULATOR_HOST"]
    req = urllib.request.Request(f"http://{host}/emulator/v1/projects/demo-library/databases/(default)/documents", method="DELETE")
    urllib.request.urlopen(req).read()


@pytest.fixture(scope="module")
def env():
    wipe()
    store = FirestoreStore("demo-library", emulator=True)
    yield store, StepContext(store, Publisher(store, MemoryPackStorage()))
    wipe()


def test_full_load_is_idempotent_and_clear_only_removes_samples(env):
    store, ctx = env
    cat = run_step("catalog", ctx)
    assert cat["titles"] == 4223 and cat["copies"] == 22840
    pl = run_step("placement", ctx)
    assert pl["coveragePct"] == 100.0
    assert run_step("summaries", ctx)["published"] > 0
    assert run_step("topics", ctx)["created"] > 300
    content = run_step("content", ctx)
    assert content["club"]["created"] == 1, content
    assert {t: v["rejected"] for t, v in content.items() if v["rejected"]} == {}, content
    assert content["roadmap"]["rows"] == 3 and content["weeklyIssue"]["rows"] == 1 and content["reel"]["rows"] >= 10
    assert "hub" in store.get("meta", "manifest")["packs"]
    assert run_step("packs", ctx)["published"] >= 1
    assert run_step("loans", ctx)["created"] == 7
    loans = store.list("loans", where=[("isSample", "==", True)])
    assert {l["status"] for l in loans} == {"active", "return_pending", "returned"} and len(loans) == 6

    # second pass writes nothing new
    again = {s: run_step(s, ctx) for s in ("catalog", "placement", "summaries", "topics", "content", "loans")}
    assert again["loans"]["created"] == 0
    assert all(v.get("created", 0) == 0 and v.get("updated", 0) == 0 for v in again["content"].values())
    assert again["catalog"]["applied"]["written"] == 0, again["catalog"]

    # clear: only samples go, the real catalog stays, books are back on the shelf
    held = [l["bookId"] for l in loans if l["status"] != "returned"]
    out = clear_samples(store)
    assert out["loans"] == 6 and out["restoredBooks"] == len(held)
    assert len(store.list_ids("titles")) == 4223
    assert all(store.get("books", b)["status"] == "on_shelf" for b in held)
    assert all(v == 0 for v in clear_samples(store).values())
    assert run_step("loans", ctx)["created"] == 7  # a load after a clear works
