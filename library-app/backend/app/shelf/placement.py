"""First placement planner (design-v2 6.5): fills each section in call-number order to ~fillTarget."""
from __future__ import annotations

import math
import statistics
from dataclasses import dataclass, field

from app.shelf.callno import call_key, call_number
from app.shelf.config import ShelfCfg, ShelfConfig


GAP_LOOKAHEAD = 30


@dataclass
class PlacedCopy:
    acc_no: int
    copy_id: str
    title_id: str
    title: str
    dept: str
    call_no: str | None
    shelf_id: str
    bay: int
    row: int
    rule: str = "seed"
    flags: list = field(default_factory=list)


@dataclass
class PlacementPlan:
    rows: list
    call_ranges: list
    summary: dict
    unplaced: list
    cse_split: dict


@dataclass
class _Unit:
    title_id: str
    is_ref: bool
    copies: list
    section: str
    sort_key: tuple
    flags: set = field(default_factory=set)
    origin: str = ""


class _Filler:
    def __init__(self, shelf: ShelfCfg):
        self.shelf = shelf
        self.n = shelf.bays * shelf.rows
        self.placed = [0] * self.n
        self.cur = 0

    def try_place(self, size: int, t: int):
        if t <= 0:
            return None
        if size <= t:
            idx = self.cur
            if self.placed[idx] + size > t:
                idx += 1
            return [idx] * size if idx < self.n else None
        idx = self.cur if self.placed[self.cur] == 0 else self.cur + 1
        out, left = [], size
        while left:
            if idx >= self.n:
                return None
            take = min(t, left)
            out += [idx] * take
            left -= take
            idx += 1
        return out

    def try_scatter(self, size: int, cap: int):
        """Copy-by-copy into any slot with hard-capacity room (last resort, splits the title)."""
        out, left = [], size
        for idx in range(self.n):
            take = min(cap - self.placed[idx], left)
            if take > 0:
                out += [idx] * take
                left -= take
            if not left:
                return out
        return None

    def commit(self, assign: list, move: bool = True):
        for i in assign:
            self.placed[i] += 1
        if move:
            self.cur = max(self.cur, assign[-1])

    @property
    def total(self) -> int:
        return sum(self.placed)


def _medians(copies, titles, cfg: ShelfConfig) -> dict:
    out = {}
    for dept, shelves in cfg.dept_default.items():
        if len(shelves) != 2:
            continue
        nums = sorted(n for c in copies if c["resourceType"] != "reference" and (c.get("department") or titles[c["titleId"]]["primaryDept"]).upper() == dept
                      for n in [call_number(c.get("callNo"))] if n is not None)
        if nums:
            out[dept] = float(statistics.median_low(nums))
    return out


def _section(copy, title, cfg: ShelfConfig, medians: dict, bulk: bool):
    flags = set()
    if copy["resourceType"] == "reference":
        return cfg.reference_shelf, flags
    if bulk and cfg.textbook_bank.get("enabled"):
        return cfg.textbook_bank["shelfId"], flags
    dept = (copy.get("department") or title["primaryDept"] or "").upper()
    shelves = cfg.dept_default.get(dept)
    if not shelves:
        return cfg.reference_shelf, {"UNKNOWN_DEPT"}
    if len(shelves) == 2:
        n = call_number(copy.get("callNo"))
        return (shelves[0] if n is not None and n <= medians.get(dept, math.inf) else shelves[1]), flags
    return shelves[0], flags


def call_ranges_for(items, shelf_order: dict) -> list:
    """Per (shelf, bay) first and last valid call number (number part only), ordered by shelf order then bay."""
    ranges: dict = {}
    for shelf_id, bay, call_no in items:
        k = call_key(call_no)
        if k is None:
            continue
        lo, hi = ranges.get((shelf_id, bay), (None, None))
        ranges[(shelf_id, bay)] = (min(lo, (k, call_no)) if lo else (k, call_no), max(hi, (k, call_no)) if hi else (k, call_no))
    return [{"shelfId": s, "bay": b, "from": lo[1].split(" ")[0], "to": hi[1].split(" ")[0]}
            for (s, b), (lo, hi) in sorted(ranges.items(), key=lambda kv: (shelf_order[kv[0][0]], kv[0][1]))]


def plan_placement(copies: list, titles: dict, cfg: ShelfConfig) -> PlacementPlan:
    copies = sorted(copies, key=lambda c: int(c["accNo"]))
    medians = _medians(copies, titles, cfg)
    groups: dict = {}
    for c in copies:
        groups.setdefault((c["titleId"], c["resourceType"] == "reference"), []).append(c)
    units = []
    for (tid, is_ref), cs in groups.items():
        t = titles[tid]
        bulk = len(cs) > cfg.bulk_copy_threshold
        section, flags = _section(cs[0], t, cfg, medians, bulk)
        call = cs[0].get("callNo") or t.get("callNoClean")
        key = call_key(call)
        sort_key = ((0, key, tid, is_ref) if key else (1, (t["title"] or "").casefold(), tid, is_ref))
        units.append(_Unit(tid, is_ref, cs, section, sort_key, flags, section))
    shelf_order = {s.shelf_id: s.order for s in cfg.shelves}
    fillers = {s.shelf_id: _Filler(s) for s in cfg.shelves}
    target = {s.shelf_id: int(s.slot_capacity * cfg.fill_target) for s in cfg.shelves}
    cap = {s.shelf_id: s.slot_capacity for s in cfg.shelves}
    own = {s.shelf_id: 0 for s in cfg.shelves}
    spilled_in = dict(own)
    spilled_out = dict(own)
    placed: list = []  # (unit, assign, shelf_id)
    spill: list = []
    for u in units:
        own[u.section] += len(u.copies)

    def place(u: _Unit, shelf_id: str, t: int, extra: set, scatter: bool = False):
        f = fillers[shelf_id]
        a = f.try_scatter(len(u.copies), t) if scatter else f.try_place(len(u.copies), t)
        if a is None:
            return False
        f.commit(a, move=not scatter)
        size = len(u.copies)
        fl = set(u.flags) | extra
        if len(set(a)) > 1:
            fl.add("BULK" if size > cfg.bulk_copy_threshold else "SPLIT")
        placed.append((u, a, shelf_id, fl))
        return True

    for shelf in cfg.shelves:
        failed = False
        t = target[shelf.shelf_id]
        f = fillers[shelf.shelf_id]
        pending = sorted((x for x in units if x.section == shelf.shelf_id), key=lambda x: x.sort_key)
        while pending:
            u = pending.pop(0)
            if not failed:
                room = t - f.placed[f.cur] if f.cur < f.n else 0
                if len(u.copies) > room and room > 0:
                    # close the gap in the current slot with the nearest following units that fit (local reorder only)
                    for v in [x for x in pending[:GAP_LOOKAHEAD]]:
                        if len(v.copies) <= t - f.placed[f.cur] and place(v, shelf.shelf_id, t, set()):
                            pending.remove(v)
            if failed or not place(u, shelf.shelf_id, t, set()):
                failed = True
                spill.append(u)

    def receivers(u: _Unit, include_origin: bool):
        if u.is_ref:
            return [cfg.reference_shelf] if include_origin else []
        others = sorted((s for s in shelf_order if s != u.origin), key=lambda s: (abs(shelf_order[s] - shelf_order[u.origin]), shelf_order[s]))
        return ([u.origin] if include_origin else []) + others

    left = []
    for u in spill:
        for r in receivers(u, False):
            if place(u, r, target[r], {"SPILL"}):
                spilled_in[r] += len(u.copies)
                spilled_out[u.origin] += len(u.copies)
                break
        else:
            left.append(u)
    unplaced: list = []
    for u in left:
        done = False
        for scatter in (False, True):
            for r in receivers(u, True):
                moved = r != u.origin
                if place(u, r, cap[r], {"OVERFLOW"} | ({"SPILL"} if moved else set()), scatter):
                    if moved:
                        spilled_in[r] += len(u.copies)
                        spilled_out[u.origin] += len(u.copies)
                    done = True
                    break
            if done:
                break
        if not done:
            unplaced += [{"accNo": c["accNo"], "copyId": c["id"], "reason": "no free slot"} for c in u.copies]

    rows = []
    for u, assign, shelf_id, fl in placed:
        shelf = fillers[shelf_id].shelf
        for c, idx in zip(u.copies, assign):
            f = set(fl)
            if u.is_ref:
                f.add("REF")
            if call_key(c.get("callNo")) is None:
                f.add("NOCALL")
            rows.append(PlacedCopy(int(c["accNo"]), c["id"], c["titleId"], c["title"], c.get("department") or titles[c["titleId"]]["primaryDept"],
                                   c.get("callNo"), shelf_id, idx // shelf.rows + 1, idx % shelf.rows + 1, "seed", sorted(f)))
    rows.sort(key=lambda r: r.acc_no)

    call_ranges = call_ranges_for(((r.shelf_id, r.bay, r.call_no) for r in rows), shelf_order)

    summary = {}
    for s in cfg.shelves:
        n = fillers[s.shelf_id].total
        t = target[s.shelf_id]
        summary[s.shelf_id] = {
            "copies": n, "hardCap": s.capacity, "target": s.bays * s.rows * t, "fillPct": round(100.0 * n / s.capacity, 1),
            "own": own[s.shelf_id], "spilledIn": spilled_in[s.shelf_id], "spilledOut": spilled_out[s.shelf_id],
            "suggestedBays": math.ceil(own[s.shelf_id] / (s.rows * t)) if t else None,
        }
    return PlacementPlan(rows, call_ranges, summary, unplaced, medians)
