"""Encode packs deterministically and bump the manifest only when content changes."""
from __future__ import annotations

import gzip
import hashlib
import json
from dataclasses import dataclass


@dataclass(frozen=True)
class PackBlob:
    raw: bytes
    gz: bytes
    sha256: str
    bytes: int
    rows: int


def encode_pack(pack: dict) -> PackBlob:
    raw = json.dumps(pack, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return PackBlob(raw=raw, gz=gzip.compress(raw, 9, mtime=0), sha256=hashlib.sha256(raw).hexdigest(),
                    bytes=len(raw), rows=len(pack.get("rows", [])))


def next_manifest(prev: dict | None, name: str, blob: PackBlob, url: str, now: str) -> dict:
    packs = dict((prev or {}).get("packs", {}))
    cur = packs.get(name)
    if cur and cur.get("sha256") == blob.sha256:
        return prev  # identical content: same version, nothing to publish
    packs[name] = {"v": (cur["v"] if cur else 0) + 1, "url": url, "sha256": blob.sha256,
                   "bytes": blob.bytes, "rows": blob.rows, "publishedAt": now}
    return {**(prev or {}), "packs": packs}


def history_entry(v: int, url: str, blob: PackBlob, now: str) -> dict:
    return {"v": v, "url": url, "sha256": blob.sha256, "bytes": blob.bytes, "rows": blob.rows,
            "gz": len(blob.gz), "publishedAt": now}
