"""Read mock content seed files and load them through the same `import_items` path as the admin import.

File format: a `*.json` file is either a dict `{type: [rows]}` or a list of rows whose type comes from the file stem
(`clubs.json`, `topics.json`, or `<type>.json`). Rows must be mock (`isMock: true`) so one click can remove them.
"""
from __future__ import annotations

import json
from pathlib import Path

from app.cms.importers import import_items
from app.cms.registry import TYPE_INFO
from app.cms.service import CmsService

STEM_TYPE = {"clubs": "club", "topics": "topic", "articles": "article", "podcasts": "podcast", "events": "event",
             "reels": "reel", "roadmaps": "roadmap"}
# Import order: referenced things first (clubs and topics before posts; reels last, since their buttons point at posts, stages and issues).
ORDER = ("topic", "club", "article", "podcast", "event", "roadmap", "weeklyIssue", "titleContent", "reel")
SEED_ROOT = Path(__file__).resolve().parents[3] / "seed"
DEFAULT_DIRS = [SEED_ROOT / "fixtures" / "cms-content", *sorted(p for p in (SEED_ROOT / "content").glob("*") if p.is_dir())]


class SeedError(Exception):
    pass


def _type_of_stem(stem: str) -> str:
    t = STEM_TYPE.get(stem, stem)
    if t not in TYPE_INFO:
        raise SeedError(f"unknown content type for file stem '{stem}'")
    return t


def read_seed_dir(path: Path) -> dict[str, list[dict]]:
    out: dict[str, list[dict]] = {}
    for f in sorted(Path(path).glob("*.json")):
        try:
            data = json.loads(f.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            raise SeedError(f"{f.name}: invalid JSON ({exc.msg})") from exc
        parts = data.items() if isinstance(data, dict) else [(_type_of_stem(f.stem), data)]
        for type_, rows in parts:
            if type_ not in TYPE_INFO:
                raise SeedError(f"{f.name}: unknown content type '{type_}'")
            if not isinstance(rows, list):
                raise SeedError(f"{f.name}: '{type_}' must be a list of rows")
            out.setdefault(type_, []).extend(rows)
    return out


def check_rows(rows_by_type: dict[str, list[dict]]) -> list[str]:
    """Problems that make a seed unfit to ship: every row must be a dict with isMock true."""
    problems = []
    for type_, rows in rows_by_type.items():
        for i, r in enumerate(rows):
            if not isinstance(r, dict) or r.get("isMock") is not True:
                problems.append(f"{type_}[{i}]: isMock must be true")
    return problems


def _override(old: list[dict], new: list[dict], type_: str) -> list[dict]:
    """Rows of a later directory replace earlier rows with the same natural key (lane seeds supersede the generic fixtures)."""
    from app.cms.importers import natural_key

    keys = {natural_key(type_, r) for r in new if isinstance(r, dict)} - {""}
    kept = [r for r in old if not (isinstance(r, dict) and natural_key(type_, r) in keys)]
    return kept + list(new)


def load_content(service: CmsService, dirs: list[Path] | None = None, *, apply: bool, require_mock: bool = True,
                 actor: str = "samples", mode: str = "publish") -> dict:
    """Dry run (apply False) validates and counts, writing nothing. Apply imports and publishes. Non-mock rows are skipped."""
    merged: dict[str, list[dict]] = {}
    for d in (DEFAULT_DIRS if dirs is None else dirs):
        if Path(d).is_dir():
            for t, rows in read_seed_dir(Path(d)).items():
                merged[t] = _override(merged.get(t, []), rows, t)
    report: dict[str, dict] = {}
    for type_ in [t for t in ORDER if t in merged] + [t for t in merged if t not in ORDER]:
        rows = merged[type_]
        usable = [r for r in rows if isinstance(r, dict) and (r.get("isMock") is True or not require_mock)]
        entry = {"rows": len(rows), "skippedNotMock": len(rows) - len(usable)}
        if apply:
            res = import_items(service, type_, usable, mode=mode, actor=actor)
            entry.update(created=len(res.created), updated=len(res.updated), unchanged=len(res.unchanged),
                         published=len(res.published), rejected=res.rejected, publishFailed=res.publish_failed)
        else:
            entry["rejected"] = dry_rejects(service, type_, usable)
        report[type_] = entry
    return report


def dry_rejects(service: CmsService, type_: str, rows: list[dict]) -> list[dict]:
    from app.cms.importers import natural_key
    from app.cms.specs import SPECS
    from app.cms.validate import validate

    ctx = service.validation_ctx(type_, publishing=False)
    bad = []
    for i, v in enumerate(rows):
        issues = validate(SPECS[type_], v, ctx)
        if issues or not natural_key(type_, v):
            bad.append({"row": i, "key": natural_key(type_, v) or None, "issues": [list(x) for x in issues]})
    return bad


def expand_dirs(root: Path) -> list[Path]:
    """A seed root and its lane subfolders (seed/content/v6, v7, ...)."""
    root = Path(root)
    return [root, *sorted(p for p in root.iterdir() if p.is_dir())] if root.is_dir() else []
