#!/usr/bin/env python3
"""Tag titles with vocabulary topics (call-number prefix and summary aliases), plus a file-only hook for a later
cheap-model batch. Nothing here calls a model or the network.

    # dry run on the small fixture (default): prints counts, writes nothing
    python backend/scripts/tag_titles.py
    # dry run against the emulator (needs FIRESTORE_EMULATOR_HOST)
    python backend/scripts/tag_titles.py --source firestore
    # write titles/{id}.topics (topicsRemoved is never touched; human edits win)
    python backend/scripts/tag_titles.py --source firestore --apply
    # later cheap-model pass: emit the batch, run it yourself, apply the results file
    python backend/scripts/tag_titles.py --source firestore --emit-batch out/batch.jsonl
    python backend/scripts/tag_titles.py --source firestore --apply-llm-results out/results.jsonl --apply
A real project needs --target project --project P --confirm-project P (never a demo- project, no emulator host set).
"""
from __future__ import annotations

import argparse
import json
import os
import pathlib
import sys
from collections import Counter

HERE = pathlib.Path(__file__).resolve()
sys.path.insert(0, str(HERE.parents[1]))
sys.path.insert(0, str(HERE.parent))

from app.cms.store import MemoryStore  # noqa: E402
from app.packs.publisher import Publisher  # noqa: E402
from app.topics.tagger import apply_llm_results, build_batch_requests, tag_title  # noqa: E402
from app.topics.vocab import load_vocab, validate_vocab  # noqa: E402

ROOT = HERE.parents[2]
DEFAULT_VOCAB = ROOT / "seed" / "topics" / "topics.csv"
DEFAULT_FIXTURE = ROOT / "seed" / "fixtures" / "tagging-sample.json"


def parse_args(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--source", choices=["fixture", "firestore"], default="fixture")
    p.add_argument("--fixture", default=str(DEFAULT_FIXTURE))
    p.add_argument("--vocab", default=str(DEFAULT_VOCAB))
    p.add_argument("--apply", action="store_true")
    p.add_argument("--emit-batch")
    p.add_argument("--apply-llm-results")
    p.add_argument("--target", choices=["emulator", "project"], default=None)
    p.add_argument("--project")
    p.add_argument("--confirm-project")
    return p.parse_args(argv)


def guard_target(args, env) -> None:
    target = args.target or "emulator"
    if target == "emulator":
        if not env.get("FIRESTORE_EMULATOR_HOST"):
            sys.exit("refusing to run: target is the emulator but FIRESTORE_EMULATOR_HOST is not set")
        return
    if not args.project or args.confirm_project != args.project:
        sys.exit("refusing to run: --target project needs --project P and a matching --confirm-project P")
    if args.project.startswith("demo-"):
        sys.exit("refusing to run: demo- projects are emulator-only")
    if env.get("FIRESTORE_EMULATOR_HOST"):
        sys.exit("refusing to run: FIRESTORE_EMULATOR_HOST is set, unset it to write to a real project")


def open_store(args):
    if args.source == "fixture":
        data = json.loads(pathlib.Path(args.fixture).read_text(encoding="utf-8"))
        store = MemoryStore()
        for t in data["titles"]:
            store.set("titles", t["id"], {k: v for k, v in t.items() if k != "id"})
        for tid, c in data.get("content", {}).items():
            store.set("titleContent", tid, c)
        return store
    guard_target(args, os.environ)
    from app.cms.firestore_store import FirestoreStore

    emulator = (args.target or "emulator") == "emulator"
    project = os.environ.get("GCLOUD_PROJECT", "demo-library") if emulator else args.project
    return FirestoreStore(project, emulator)


def run(args, store) -> dict:
    vocab = load_vocab(args.vocab)
    errs = validate_vocab(vocab)
    if errs:
        sys.exit("vocabulary invalid: " + "; ".join(errs[:5]))
    titles = {t["id"]: t for t in store.list("titles")}
    content = {c["id"]: c for c in store.list("titleContent")}
    report: dict = {"titles": len(titles), "applied": False, "source": args.source}
    ops: list = []

    if args.apply_llm_results:
        stats: dict = {}
        lines = pathlib.Path(args.apply_llm_results).read_text(encoding="utf-8").splitlines()
        results = apply_llm_results(lines, vocab, titles, stats)
        for r in results:
            if r["added"]:
                ops.append(("titles", r["titleId"], {"topics": r["topics"]}, True))
        report.update(mode="apply-llm-results", stats=stats, titlesChanged=len(ops))
    else:
        by_source: Counter = Counter()
        untagged: list[dict] = []
        for tid, t in sorted(titles.items()):
            new = tag_title(t, content.get(tid), vocab, existing=t.get("topics") or [], removed=set(t.get("topicsRemoved") or []))
            by_source.update(e["source"] for e in new)
            if not new:
                untagged.append({"id": tid, **t})
            if new != (t.get("topics") or []):
                ops.append(("titles", tid, {"topics": new}, True))
        report.update(mode="tag", titlesChanged=len(ops), untagged=len(untagged), tagsBySource=dict(by_source),
                      tagged=len(titles) - len(untagged))
        if args.emit_batch:
            reqs = build_batch_requests(untagged, vocab)
            out = pathlib.Path(args.emit_batch)
            out.parent.mkdir(parents=True, exist_ok=True)
            out.write_text("".join(json.dumps(r, sort_keys=True) + "\n" for r in reqs), encoding="utf-8")
            report["batchRequests"] = len(reqs)

    if args.apply and ops:
        store.commit(ops)
        Publisher(store, None).mark_dirty(["catalog"])  # the catalog pack carries the topics column
        report["applied"] = True
    return report


def main(argv=None) -> int:
    args = parse_args(argv)
    store = open_store(args)
    print(json.dumps(run(args, store), sort_keys=True, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
