#!/usr/bin/env python3
"""Nightly shelf-memory job: fold new placement events into `shelfModel/dept` and refresh `shelfModel/suggestions`.

    FIRESTORE_EMULATOR_HOST=localhost:8080 python backend/scripts/run_shelf_model.py
    python backend/scripts/run_shelf_model.py --target project --project P --confirm-project P

It never writes `config/shelfRules`: range changes are only suggested; the admin applies them in the app.
Run it by hand or from a scheduler; V3 wires no scheduler.
"""
from __future__ import annotations

import argparse
import os
import pathlib
import sys
from datetime import datetime, timezone

HERE = pathlib.Path(__file__).resolve()
sys.path.insert(0, str(HERE.parents[1]))
sys.path.insert(0, str(HERE.parent))

import import_catalog as ic  # noqa: E402
from app.shelf.model_job import fold_events, range_suggestions  # noqa: E402

EVENT_WINDOW_DAYS = 30


def run(client, now: str | None = None) -> dict:
    now = now or datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")
    model_ref = client.collection("shelfModel").document("dept")
    snap = model_ref.get()
    state = snap.to_dict() if snap.exists else {}
    since = state.get("processedUntil") or ""
    q = client.collection("locationEvents")
    if since:
        q = q.where("at", ">", since)
    new_events = [d.to_dict() for d in q.order_by("at").stream()]
    folded = fold_events(state, new_events)
    wrote_model = folded != {k: state.get(k) for k in ("counts", "processedUntil")} and (new_events or not snap.exists)
    if wrote_model:
        model_ref.set({**state, **folded})

    rules_snap = client.collection("config").document("shelfRules").get()
    rules = rules_snap.to_dict() if rules_snap.exists else {}
    from datetime import timedelta
    cutoff = (datetime.fromisoformat(now.replace("Z", "+00:00")) - timedelta(days=EVENT_WINDOW_DAYS)).isoformat().replace("+00:00", "Z")
    recent = [d.to_dict() for d in client.collection("locationEvents").where("at", ">=", cutoff).stream()]
    fresh = range_suggestions(recent, rules, now)

    sug_ref = client.collection("shelfModel").document("suggestions")
    old = sug_ref.get()
    old_items = (old.to_dict() or {}).get("items", []) if old.exists else []
    done = {i["id"]: i for i in old_items if i.get("status") in ("applied", "dismissed")}
    items = [done.get(i["id"], i) for i in fresh] + [i for k, i in done.items() if k not in {f["id"] for f in fresh}]
    items.sort(key=lambda i: i["id"])
    wrote_sug = not old.exists or (old.to_dict() or {}).get("items") != items
    if wrote_sug:
        sug_ref.set({"items": items, "generatedAt": now})
    return {"events": len(new_events), "suggestions": len([i for i in items if i.get("status") == "open"]),
            "wroteModel": bool(wrote_model), "wroteSuggestions": bool(wrote_sug)}


def parse_args(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--target", choices=["emulator", "project"], default=None)
    p.add_argument("--project")
    p.add_argument("--confirm-project")
    return p.parse_args(argv)


def main(argv=None) -> int:
    args = parse_args(argv)
    ic.guard_target(args, os.environ)
    emulator = (args.target or "emulator") == "emulator"
    port = ic.FirestorePort(args.project or "demo-library", emulator)
    print(run(port.client))
    return 0


if __name__ == "__main__":
    sys.exit(main())
