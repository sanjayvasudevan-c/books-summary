#!/usr/bin/env python
"""Fine-tune all-MiniLM-L6-v2 on the pack data: intent head (16 intents, entities masked) + contrastive retrieval.

    python backend/scripts/assistant/train.py [--epochs 3] [--max-minutes 25] [--out backend/models/assistant-v1]

CPU only. Golden questions are excluded from both training sets. Writes <out>/hf (torch weights, NOT committed),
<out>/intent_head.npz and <out>/train_report.json. Next: export_onnx.py.
"""
from __future__ import annotations

import argparse
import json
import random
import time

import numpy as np

from common import BASE_MODEL, MAX_LEN, OUT, build_corpus, contrastive_pairs, golden, intent_rows, training_packs, Lexicon

HEAD_SCALE = 10.0
INTENTS = None


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--epochs", type=int, default=3)
    ap.add_argument("--batch", type=int, default=32)
    ap.add_argument("--max-minutes", type=float, default=25.0)
    ap.add_argument("--intent-rows", type=int, default=2400)
    ap.add_argument("--pairs", type=int, default=2400)
    ap.add_argument("--out", default=str(OUT))
    ap.add_argument("--seed", type=int, default=9)
    ap.add_argument("--random-init", action="store_true",
                    help="PIPELINE SMOKE TEST ONLY: same architecture and tokenizer, randomly initialised weights (no weight download). "
                         "Not a fine-tuned model; its numbers say nothing about fine-tuning.")
    args = ap.parse_args()

    import torch
    import torch.nn.functional as F
    from transformers import AutoConfig, AutoModel, AutoTokenizer

    from app.assistant.intents import INTENTS as CLASSES

    torch.manual_seed(args.seed)
    torch.set_num_threads(4)
    random.seed(args.seed)
    out = __import__("pathlib").Path(args.out)
    (out).mkdir(parents=True, exist_ok=True)

    corpus = build_corpus(training_packs())
    lex = Lexicon(corpus)
    exclude = golden.exclusion_set()
    rows = intent_rows(corpus, lex, exclude, cap=args.intent_rows)
    pairs = contrastive_pairs(corpus, exclude, cap=args.pairs)
    rng = random.Random(args.seed)
    rng.shuffle(rows)
    n_val = max(CLASSES.__len__() * 5, len(rows) // 12)
    val, train = rows[:n_val], rows[n_val:]
    print(f"intent rows train={len(train)} val={len(val)}  contrastive pairs={len(pairs)}  total={len(rows) + len(pairs)}")

    tok = AutoTokenizer.from_pretrained(BASE_MODEL)
    model = AutoModel.from_config(AutoConfig.from_pretrained(BASE_MODEL)) if args.random_init else AutoModel.from_pretrained(BASE_MODEL)
    head = torch.nn.Linear(model.config.hidden_size, len(CLASSES))
    torch.nn.init.zeros_(head.weight)
    torch.nn.init.zeros_(head.bias)
    params = sum(p.numel() for p in model.parameters())
    opt = torch.optim.AdamW([{"params": model.parameters(), "lr": 4e-5}, {"params": head.parameters(), "lr": 3e-3}], weight_decay=0.01)

    def embed(texts: list[str]):
        b = tok(texts, padding=True, truncation=True, max_length=MAX_LEN, return_tensors="pt")
        h = model(**b).last_hidden_state
        m = b["attention_mask"].unsqueeze(-1).float()
        return F.normalize((h * m).sum(1) / m.sum(1).clamp(min=1e-9), dim=-1)

    y_of = {c: i for i, c in enumerate(CLASSES)}
    steps_per_epoch = -(-max(len(train), len(pairs)) // args.batch)
    total = steps_per_epoch * args.epochs
    sched = torch.optim.lr_scheduler.LambdaLR(opt, lambda s: min(1.0, (s + 1) / 20) * max(0.05, 1 - s / total))
    t0 = time.perf_counter()
    step = 0
    log = []
    for ep in range(args.epochs):
        rng.shuffle(train)
        rng.shuffle(pairs)
        for s in range(steps_per_epoch):
            if (time.perf_counter() - t0) / 60 > args.max_minutes:
                print("time box reached, stopping early")
                break
            model.train()
            ib = [train[(s * args.batch + k) % len(train)] for k in range(args.batch)]
            pb, seen = [], set()
            for k in range(len(pairs)):
                q, p, did = pairs[(s * args.batch + k) % len(pairs)]
                if did in seen:
                    continue
                seen.add(did)
                pb.append((q, p))
                if len(pb) == args.batch:
                    break
            e = embed([t for t, _ in ib])
            logits = head(e * HEAD_SCALE)
            l_cls = F.cross_entropy(logits, torch.tensor([y_of[y] for _, y in ib]))
            qe, pe = embed([q for q, _ in pb]), embed([p for _, p in pb])
            sim = qe @ pe.T * 20.0
            lab = torch.arange(len(pb))
            l_con = (F.cross_entropy(sim, lab) + F.cross_entropy(sim.T, lab)) / 2
            loss = l_cls + l_con
            opt.zero_grad()
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            opt.step()
            sched.step()
            step += 1
            if step % 10 == 0 or step == 1:
                log.append({"step": step, "cls": round(l_cls.item(), 4), "con": round(l_con.item(), 4)})
                print(f"ep {ep} step {step}/{total} cls {l_cls.item():.3f} con {l_con.item():.3f}  {time.perf_counter() - t0:.0f}s", flush=True)
        else:
            continue
        break
    train_s = time.perf_counter() - t0

    model.eval()
    with torch.no_grad():
        ve = torch.cat([embed([t for t, _ in val[i:i + 64]]) for i in range(0, len(val), 64)])
        vz = head(ve * HEAD_SCALE)
        vy = torch.tensor([y_of[y] for _, y in val])
        best_T, best_nll = 1.0, 1e9
        for T in [0.5, 0.75, 1.0, 1.25, 1.5, 2.0, 2.5, 3.0, 4.0]:
            nll = F.cross_entropy(vz / T, vy).item()
            if nll < best_nll:
                best_T, best_nll = T, nll
        val_acc = (vz.argmax(1) == vy).float().mean().item()
    model.save_pretrained(out / "hf")
    tok.save_pretrained(out / "hf")
    np.savez(out / "intent_head.npz", W=(head.weight.detach().numpy() * HEAD_SCALE).astype(np.float32),
             b=head.bias.detach().numpy().astype(np.float32), T=np.float32(best_T), classes=np.array(CLASSES))
    report = {"base": BASE_MODEL, "randomInit": args.random_init, "params": params, "epochs": args.epochs, "steps": step, "trainSeconds": round(train_s, 1),
              "intentTrainRows": len(train), "intentValRows": len(val), "pairs": len(pairs), "maxLen": MAX_LEN,
              "valAcc": round(val_acc, 4), "temperature": best_T, "valNll": round(best_nll, 4), "log": log}
    (out / "train_report.json").write_text(json.dumps(report, indent=1))
    print(json.dumps({k: v for k, v in report.items() if k != "log"}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
