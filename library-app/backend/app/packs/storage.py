"""Upload packs to Cloud Storage (emulator or a real bucket) and compute their public URL."""
from __future__ import annotations

import uuid
from urllib.parse import quote

CACHE_CONTROL = "public, max-age=31536000, immutable"


def object_name(name: str, v: int) -> str:
    return f"packs/{name}.v{v}.json.gz"


def download_token(sha256: str) -> str:
    return str(uuid.uuid5(uuid.NAMESPACE_URL, sha256))


def public_url(bucket: str, name: str, v: int, sha256: str, emulator_host: str | None = None) -> str:
    base = f"http://{emulator_host}" if emulator_host else "https://firebasestorage.googleapis.com"
    return f"{base}/v0/b/{bucket}/o/{quote(object_name(name, v), safe='')}?alt=media&token={download_token(sha256)}"


def upload_pack(bucket_obj, bucket_name: str, name: str, v: int, blob, emulator_host: str | None = None) -> str:
    obj = bucket_obj.blob(object_name(name, v))
    obj.content_encoding = "gzip"
    obj.cache_control = CACHE_CONTROL
    obj.metadata = {"firebaseStorageDownloadTokens": download_token(blob.sha256)}
    obj.upload_from_string(blob.gz, content_type="application/json")
    return public_url(bucket_name, name, v, blob.sha256, emulator_host)


def download_pack(bucket_obj, name: str, v: int) -> bytes:
    return bucket_obj.blob(object_name(name, v)).download_as_bytes()
