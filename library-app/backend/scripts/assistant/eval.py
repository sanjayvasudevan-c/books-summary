#!/usr/bin/env python
"""Measure the assistant: baseline vs fine-tuned intent accuracy, BM25 vs hybrid recall@5, latency, cold start, model size.

    python backend/scripts/assistant/eval.py [--dir backend/models/assistant-v1] [--show-misses]

Everything printed is measured by this run. If the model folder is absent the fine-tuned columns are printed as NOT RUN.
"""
from __future__ import annotations

import argparse
import json
import os
import time
from pathlib import Path

from common import OUT, gw, golden
from app.assistant.devpacks import real_packs
from app.assistant.index import DictPackReader, IndexHolder
from app.assistant.neural import FILES, neural_factory
from app.assistant.policy import BOOK_KINDS
from app.assistant.service import Assistant


def recall_at_5(ix, rows) -> tuple[float, int]:
    hit = n = 0
    for r in rows:
        want = set(r["expect"].get("titleIds") or [])
        if not want:
            continue
        seen: list[str] = []
        for h in ix.retriever.search(r["q"], k=40, kinds=set(BOOK_KINDS)):
            if h.doc.title_id and h.doc.title_id not in seen:
                seen.append(h.doc.title_id)
            if len(seen) == 5:
                break
        n += 1
        hit += bool(want & set(seen))
    return (round(hit / n, 4) if n else 0.0), n


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dir", default=str(OUT))
    ap.add_argument("--show-misses", action="store_true")
    args = ap.parse_args()
    folder = Path(args.dir)
    have = all((folder / f).exists() for f in FILES)
    ex = golden.exclusion_set()
    worlds = {"mock": gw.world(), "real": real_packs()}
    factory = neural_factory({"ASSISTANT_MODEL_DIR": str(folder)}) if have else None
    report: dict = {"modelDir": str(folder), "fineTuned": "NOT RUN (model folder absent)" if not have else "run"}
    if have:
        meta = json.loads((folder / "meta.json").read_text())
        report["meta"] = meta
        report["onnxMB"] = round((folder / "model.int8.onnx").stat().st_size / 1e6, 1)
        if meta.get("train", {}).get("randomInit"):
            report["WARNING"] = "randomInit model: pipeline smoke test only, NOT a fine-tuned model"
    for name, packs in worlds.items():
        rows = golden.load(name)
        res = {}
        for label, fac in (("baseline", None), ("fineTuned", factory)):
            if label == "fineTuned" and factory is None:
                res[label] = "NOT RUN"
                continue
            t0 = time.perf_counter()
            holder = IndexHolder(DictPackReader(packs), exclude=ex, neural=fac)
            ix = holder.get()
            cold = time.perf_counter() - t0
            out = golden.run(Assistant(holder), rows)
            res[label] = {"model": ix.model.name, "coldStartS": round(cold, 3), "all": golden.summarise(out),
                          "heldOutOdd": golden.summarise(out, lambda i: i % 2 == 1),
                          "recall@5": recall_at_5(ix, rows), "indexStats": ix.train_stats}
            if args.show_misses:
                for m in golden.misses(out):
                    print(f"  [{name}/{label}] MISS {m['q']!r} -> {m['got']} p={m['p']:.2f} {[k for k, v in m['ok'].items() if not v]}")
        report[name] = res
    print(json.dumps(report, indent=1, default=str))
    if have:
        (folder / "eval.json").write_text(json.dumps(report, indent=1, default=str))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
