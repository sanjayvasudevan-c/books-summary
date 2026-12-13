"""The sample-data loader: ordered, idempotent steps shared by `scripts/load_samples.py` and the dev routes.

Emulator only. Every step re-checks the emulator environment itself; there is no way to point it at a real project.
"""
from __future__ import annotations

import contextlib
import importlib
import io
import json
import os
import sys
import tempfile
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Any

from app.samples.content import SeedError, load_content
from app.samples.loans import ensure_sample_loans

SCRIPTS = Path(__file__).resolve().parents[2] / "scripts"
STEPS = ("accounts", "catalog", "placement", "summaries", "topics", "content", "packs", "loans")


@dataclass
class StepContext:
    store: Any
    publisher: Any = None
    auth_mod: Any = None
    now: datetime | None = None


def require_emulator(env=os.environ) -> None:
    if not env.get("FIRESTORE_EMULATOR_HOST"):
        raise SeedError("refusing to run: FIRESTORE_EMULATOR_HOST is not set (sample data is emulator-only)")


def _script(name: str):
    if str(SCRIPTS) not in sys.path:
        sys.path.insert(0, str(SCRIPTS))
    return importlib.import_module(name)


def _run_main(mod, argv: list[str]) -> dict:
    """Run a script's main(argv), capturing its JSON report. A guard's SystemExit becomes a SeedError."""
    buf = io.StringIO()
    try:
        with contextlib.redirect_stdout(buf):
            rc = mod.main(argv)
    except SystemExit as exc:
        raise SeedError(str(exc.code)) from exc
    if rc:
        raise SeedError(f"{mod.__name__} exited with {rc}")
    text = buf.getvalue()
    try:
        return json.loads(text[text.index("{"):])
    except ValueError:
        return {"output": text[-300:]}


def _service(ctx: StepContext):
    from app.cms.service import CmsService

    if ctx.publisher is None:
        raise SeedError("storage_not_configured")
    now = ctx.now or datetime.now()
    return CmsService(ctx.store, ctx.publisher, lambda: set(ctx.store.list_ids("titles")), lambda: now.strftime("%Y-%m-%dT%H:%M:%SZ"))


def _firebase_auth():
    import firebase_admin
    from firebase_admin import auth

    if not firebase_admin._apps:
        firebase_admin.initialize_app(options={"projectId": os.environ.get("GCLOUD_PROJECT", "demo-library")})
    return auth


def step_accounts(ctx: StepContext) -> dict:
    if not os.environ.get("FIREBASE_AUTH_EMULATOR_HOST") and ctx.auth_mod is None:
        raise SeedError("refusing to run: FIREBASE_AUTH_EMULATOR_HOST is not set")
    seed = _script("seed_emulator")
    accounts = seed.parse_dev_accounts()
    seed.seed(ctx.auth_mod or _firebase_auth(), ctx.store, accounts, [])  # accounts only, never the demo books
    return {"accounts": [a["email"] for a in accounts]}


def step_catalog(ctx: StepContext) -> dict:
    out = _run_main(_script("import_catalog"), ["--target", "emulator"])
    return {"titles": out["summary"].get("titles"), "copies": out["summary"].get("copies"), "plan": out.get("plan"),
            "applied": out.get("applied")}


def step_placement(ctx: StepContext) -> dict:
    out = _run_main(_script("seed_placement"), ["--apply", "--run-id", "console-sample", "--target", "emulator",
                                                  "--out", str(Path(tempfile.gettempdir()) / "library-console-placement")])
    return {"placed": out.get("placed"), "totalCopies": out.get("totalCopies"), "coveragePct": out.get("coveragePct"),
            "applied": out.get("applied")}


def step_summaries(ctx: StepContext) -> dict:
    from app.cms.books_json import import_books_json

    ic = _script("import_catalog")
    data = json.loads(Path(ic.DEFAULT_BOOKS_JSON).read_text(encoding="utf-8"))
    res = import_books_json(_service(ctx), data, mode="publish", actor="samples")
    return {"published": len(res.published), "needsReview": len(res.created) + len(res.updated) - len(res.published),
            "rejected": len(res.rejected), "skipped": len(res.skipped)}


def step_topics(ctx: StepContext) -> dict:
    """The 364-topic vocabulary (what seed_content.py preloads), so lane seeds that reference topic slugs are not rejected bad_ref."""
    import csv

    created = 0
    with open(SCRIPTS.parent.parent / "seed" / "topics" / "topics.csv", encoding="utf-8", newline="") as f:
        for r in csv.DictReader(f):
            if ctx.store.get("topics", r["slug"]) is None:
                ctx.store.set("topics", r["slug"], {"slug": r["slug"], "name": r["name"], "status": "published", "version": 1})
                created += 1
    return {"created": created}


def step_content(ctx: StepContext) -> dict:
    return load_content(_service(ctx), apply=True)


def step_packs(ctx: StepContext) -> dict:
    if ctx.publisher is None:
        return {"skipped": "storage_not_configured"}
    from app.packs.rebuild import build_named_pack

    ctx.publisher.mark_dirty(["catalog"])
    done = ctx.publisher.publish_pending(lambda n: build_named_pack(n, ctx.store))
    return {"published": len(done)}


def step_loans(ctx: StepContext) -> dict:
    return ensure_sample_loans(ctx.store, ctx.now or datetime.now().astimezone())


_STEP_FN = {"accounts": step_accounts, "catalog": step_catalog, "placement": step_placement, "summaries": step_summaries,
            "topics": step_topics, "content": step_content, "packs": step_packs, "loans": step_loans}


def run_step(name: str, ctx: StepContext) -> dict:
    if name not in _STEP_FN:
        raise KeyError(name)
    require_emulator()
    return _STEP_FN[name](ctx)


def run_all(ctx: StepContext, steps=STEPS) -> dict[str, dict]:
    return {s: run_step(s, ctx) for s in steps}
