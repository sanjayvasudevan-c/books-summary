"""Placement CSV: write, read (Excel-tolerant) and validate edited rows."""
from __future__ import annotations

import csv
from dataclasses import dataclass, field

from app.shelf.config import ShelfConfig

COLUMNS = ["accNo", "copyId", "titleId", "title", "dept", "callNo", "shelfId", "bay", "row", "rule", "flags"]


def write_csv(rows, path) -> None:
    with open(path, "w", encoding="utf-8", newline="") as fh:
        w = csv.writer(fh, lineterminator="\n")
        w.writerow(COLUMNS)
        for r in rows:
            w.writerow([r.acc_no, r.copy_id, r.title_id, r.title, r.dept, r.call_no or "", r.shelf_id, r.bay, r.row, r.rule, ";".join(r.flags)])


def read_csv(path) -> list:
    out = []
    with open(path, encoding="utf-8-sig", newline="") as fh:
        reader = csv.DictReader(fh)
        for rec in reader:
            row = {(k or "").strip().lower(): (v or "").strip() for k, v in rec.items()}
            if any(row.values()):
                out.append(row)
    return out


@dataclass
class ValidationResult:
    accepted: list = field(default_factory=list)
    rejected: list = field(default_factory=list)
    moved: int = 0
    overflow_slots: list = field(default_factory=list)


def _int(v):
    try:
        f = float(v)
    except (TypeError, ValueError):
        return None
    return int(f) if f == int(f) else None


def validate_rows(rows: list, cfg: ShelfConfig, copies: dict, current: dict | None = None) -> ValidationResult:
    res = ValidationResult()
    shelves = {s.shelf_id: s for s in cfg.shelves}
    seen: set = set()
    prepared = []
    for i, r in enumerate(rows):
        line = i + 2
        acc = _int(r.get("accno"))

        def reject(reason, acc=acc, line=line):
            res.rejected.append({"line": line, "accNo": acc, "reason": reason})

        bay, row = _int(r.get("bay")), _int(r.get("row"))
        if acc is None or bay is None or row is None:
            reject("bad number")
            continue
        if acc in seen:
            reject("duplicate accNo")
            continue
        seen.add(acc)
        copy_id = r.get("copyid") or f"LIB1:ACC-{acc}"
        if copy_id not in copies:
            reject("unknown copy")
            continue
        sh = shelves.get(r.get("shelfid", ""))
        if not sh or not (1 <= bay <= sh.bays and 1 <= row <= sh.rows):
            reject("slot outside geometry")
            continue
        if copies[copy_id].get("resourceType") == "reference":
            ok = (sh.shelf_id == cfg.reference_shelf) if cfg.reference_policy == "ref_shelf" else (sh.shelf_id == cfg.reference_shelf or row == cfg.reference_row)
            if not ok:
                reject("reference copy outside reference area")
                continue
        prepared.append((acc, line, copy_id, sh, bay, row, r))
    used: dict = {}
    for acc, line, copy_id, sh, bay, row, r in sorted(prepared, key=lambda p: p[0]):
        key = (sh.shelf_id, bay, row)
        if used.get(key, 0) + 1 > sh.slot_capacity:
            res.rejected.append({"line": line, "accNo": acc, "reason": "slot over capacity"})
            tag = f"{sh.shelf_id}:B{bay}:R{row}"
            if tag not in res.overflow_slots:
                res.overflow_slots.append(tag)
            continue
        used[key] = used.get(key, 0) + 1
        res.accepted.append({"accNo": acc, "copyId": copy_id, "shelfId": sh.shelf_id, "bay": bay, "row": row,
                             "rule": r.get("rule") or "seed", "flags": r.get("flags", "")})
        if current is None or current.get(copy_id) != key:
            res.moved += 1
    res.rejected.sort(key=lambda x: x["line"])
    return res
