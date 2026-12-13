#!/usr/bin/env python
"""Export the fine-tuned encoder to ONNX, quantise to int8 (dynamic), precompute doc vectors, write meta.json.

    python backend/scripts/assistant/export_onnx.py [--out backend/models/assistant-v1]

Serve time needs only: model.int8.onnx, tokenizer.json, intent_head.npz, doc_vectors.npz, meta.json (onnxruntime + tokenizers + numpy).
"""
from __future__ import annotations

import argparse
import json
import time
from pathlib import Path

import numpy as np

from common import MAX_LEN, OUT, build_corpus, training_packs, gw, passage_text
from app.assistant.passages import passage_hash


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(OUT))
    args = ap.parse_args()
    out = Path(args.out)

    import torch
    from onnxruntime.quantization import QuantType, quantize_dynamic
    from transformers import AutoModel, AutoTokenizer

    tok = AutoTokenizer.from_pretrained(out / "hf")
    model = AutoModel.from_pretrained(out / "hf").eval()

    class Enc(torch.nn.Module):
        def __init__(self, m):
            super().__init__()
            self.m = m

        def forward(self, input_ids, attention_mask):
            h = self.m(input_ids=input_ids, attention_mask=attention_mask).last_hidden_state
            m = attention_mask.unsqueeze(-1).to(h.dtype)
            e = (h * m).sum(1) / m.sum(1).clamp(min=1e-9)
            return torch.nn.functional.normalize(e, dim=-1)

    b = tok(["where is operating system concepts", "books on deadlocks and scheduling"], padding=True, return_tensors="pt")
    fp32 = out / "model.fp32.onnx"
    torch.onnx.export(Enc(model), (b["input_ids"], b["attention_mask"]), str(fp32), input_names=["input_ids", "attention_mask"],
                      output_names=["embedding"], dynamic_axes={"input_ids": {0: "b", 1: "s"}, "attention_mask": {0: "b", 1: "s"},
                                                                "embedding": {0: "b"}}, opset_version=17, dynamo=False)
    int8 = out / "model.int8.onnx"
    quantize_dynamic(str(fp32), str(int8), weight_type=QuantType.QInt8)
    tok.backend_tokenizer.save(str(out / "tokenizer.json"))

    from app.assistant.neural import OnnxEncoder

    enc = OnnxEncoder(out)
    probe = ["is operating system concepts available", "chapter on virtual memory", "books on thermodynamics", "what is a deadlock"]
    fresh = AutoModel.from_pretrained(out / "hf").eval()  # export tracing can alter the module; compare against a clean load
    with torch.no_grad():
        ref = Enc(fresh)(**{k: v for k, v in tok(probe, padding=True, truncation=True, max_length=MAX_LEN, return_tensors="pt").items()
                            if k in ("input_ids", "attention_mask")}).numpy()
    got = enc.encode(probe)
    cos = float(np.mean(np.sum(ref * got, axis=1)))
    print(f"fp32 torch vs int8 onnx+tokenizers mean cosine {cos:.4f}")

    docs = {}
    for packs in (training_packs(), gw.world()):
        for d in build_corpus(packs).docs:
            t = passage_text(d)
            docs[(d.id, passage_hash(t))] = t
    keys = sorted(docs)
    t0 = time.perf_counter()
    vecs = enc.encode([docs[k] for k in keys])
    secs = time.perf_counter() - t0
    np.savez_compressed(out / "doc_vectors.npz", ids=np.array([k[0] for k in keys]), hashes=np.array([k[1] for k in keys]),
                        vecs=vecs.astype(np.float16))
    print(f"embedded {len(keys)} docs in {secs:.1f}s ({len(keys) / secs:.0f} docs/s)")
    rep = json.loads((out / "train_report.json").read_text()) if (out / "train_report.json").exists() else {}
    meta = {"name": "local-ft-1", "base": rep.get("base"), "dim": int(enc.dim), "maxLen": MAX_LEN, "quantisation": "onnxruntime dynamic int8",
            "onnxBytes": int8.stat().st_size, "fp32Bytes": fp32.stat().st_size, "docVectors": len(keys),
            "docVectorsBytes": (out / "doc_vectors.npz").stat().st_size, "int8VsTorchCosine": round(cos, 4),
            "docsPerSecond": round(len(keys) / secs, 1), "train": {k: v for k, v in rep.items() if k != "log"}}
    (out / "meta.json").write_text(json.dumps(meta, indent=1))
    print(json.dumps(meta))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
