"""Upload the four generated ambient loops to Storage `ambient/` and register them in `config/ambient` (emulator only).

The loops come from `scripts/audio/gen_ambient.py` (CC0, no third-party samples) and sit in `seed/content/v7/ambient/`
with a manifest. The client reads `config/ambient` for the track list and plays the `url` of a track; it downloads a loop
only on the first unmute. Storage rules allow `audio/mp4` under 300 KB, so the same limits are enforced here.
"""
from __future__ import annotations

import hashlib
import json
import uuid
from pathlib import Path
from typing import Any
from urllib.parse import quote

AMBIENT_DIR = Path(__file__).resolve().parents[3] / "seed" / "content" / "v7" / "ambient"
MAX_BYTES = 300 * 1024
CONTENT_TYPE = "audio/mp4"


class AmbientSeedError(Exception):
    pass


def plan(directory: Path = AMBIENT_DIR) -> list[dict]:
    """The tracks to upload, checked against the manifest and the Storage rules limits. Raises AmbientSeedError."""
    manifest = json.loads((directory / "manifest.json").read_text(encoding="utf-8"))
    if manifest.get("encoded") is not True:
        raise AmbientSeedError("manifest says the loops are not encoded (WAV is for local checks only); re-run gen_ambient.py with ffmpeg")
    out = []
    for t in manifest.get("tracks", []):
        path = directory / t["file"]
        if not path.is_file():
            raise AmbientSeedError(f"{t['file']} is missing")
        data = path.read_bytes()
        if len(data) >= MAX_BYTES:
            raise AmbientSeedError(f"{t['file']} is {len(data)} bytes; the limit is under {MAX_BYTES}")
        if t.get("contentType", CONTENT_TYPE) != CONTENT_TYPE:
            raise AmbientSeedError(f"{t['file']}: content type must be {CONTENT_TYPE}")
        out.append({"id": t["id"], "label": t.get("label", t["id"]), "file": t["file"], "path": f"ambient/{t['file']}",
                    "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest(), "data": data})
    if not out:
        raise AmbientSeedError("the manifest lists no tracks")
    return out


def public_url(bucket: str, path: str, sha256: str, emulator_host: str | None) -> str:
    base = f"http://{emulator_host}" if emulator_host else "https://firebasestorage.googleapis.com"
    token = str(uuid.uuid5(uuid.NAMESPACE_URL, sha256))
    return f"{base}/v0/b/{bucket}/o/{quote(path, safe='')}?alt=media&token={token}"


def upload_ambient(bucket_obj: Any, bucket_name: str, store: Any, *, emulator_host: str | None, directory: Path = AMBIENT_DIR) -> dict:
    """Upload each loop (idempotent: same object names) and write `config/ambient` = {tracks: [{id, label, path, url}]}."""
    tracks = []
    for t in plan(directory):
        blob = bucket_obj.blob(t["path"])
        blob.cache_control = "public, max-age=31536000, immutable"
        blob.metadata = {"firebaseStorageDownloadTokens": str(uuid.uuid5(uuid.NAMESPACE_URL, t["sha256"]))}
        blob.upload_from_string(t["data"], content_type=CONTENT_TYPE)
        tracks.append({"id": t["id"], "label": t["label"], "path": t["path"], "url": public_url(bucket_name, t["path"], t["sha256"], emulator_host)})
    store.set("config", "ambient", {"tracks": tracks})
    return {"uploaded": len(tracks), "tracks": [t["id"] for t in tracks]}
