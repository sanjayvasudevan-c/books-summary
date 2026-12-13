#!/usr/bin/env bash
# Build the V9 assistant model artifacts into backend/models/assistant-v1 (gitignored) and measure them.
#   backend/scripts/assistant/build_model.sh [--publish gs://BUCKET/assistant-v1]
# Needs: pip install -r backend/requirements-train.txt, and network access to huggingface.co (weights of
# sentence-transformers/all-MiniLM-L6-v2). Publishing only runs with --publish and an authenticated gsutil.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
PY="${PYTHON:-python}"
OUT="$HERE/../../models/assistant-v1"
cd "$HERE"
"$PY" train.py --out "$OUT"
"$PY" export_onnx.py --out "$OUT"
"$PY" eval.py --dir "$OUT" --show-misses
if [ "${1:-}" = "--publish" ] && [ -n "${2:-}" ]; then
  # only the serve-time files go to the bucket (never hf/ or the fp32 model)
  for f in model.int8.onnx tokenizer.json intent_head.npz doc_vectors.npz meta.json eval.json; do gsutil cp "$OUT/$f" "$2/$f"; done
fi
