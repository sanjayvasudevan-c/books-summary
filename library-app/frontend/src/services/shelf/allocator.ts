import { Slot } from '../../types';
import { callKey, callNumber, compareCall, normalizeCallNo } from './callNo';
import { reasonFor, FULL_SUFFIX, ReasonData } from './reasons';
import { allSlotsInOrder, compareSlots, inGeometry, parseSlotKey, sameSlot, slotFree, slotKey } from './slots';
import { AllocCtx, AllocInput, Candidate, RuleId, ShelfGeom, ShelfRules, Suggestion } from './types';

export class NoFreeSpaceError extends Error {
  constructor(message = 'No free shelf space; add bays in Shelf Setup') {
    super(message);
    this.name = 'NoFreeSpaceError';
  }
}

const BASE: Record<RuleId, number> = { R1: 100, R2: 90, R3: 80, R4: 70, R5: 60, R6: 50, R7: 40, R8: 10 };
const ALT_COUNT = 2;

interface Raw {
  slot: Slot;
  rule: RuleId;
  base: number;
  data: ReasonData;
}

type Filter = (s: Slot) => boolean;

/** Slots in geometry order sorted by (shelf order diff, bay diff, row diff, slot order) from `origin`. */
function nearestFree(shelves: Record<string, ShelfGeom>, origin: Slot, ok: Filter, exclude: Set<string> = new Set()): Slot | null {
  const cmp = compareSlots(shelves);
  const oOrder = shelves[origin.shelfId]?.order ?? 0;
  let best: Slot | null = null;
  let bestD: [number, number, number] = [0, 0, 0];
  for (const s of allSlotsInOrder(shelves)) {
    if (slotFree(shelves, s) <= 0 || !ok(s) || exclude.has(slotKey(s))) continue;
    const d: [number, number, number] = [Math.abs(shelves[s.shelfId].order - oOrder), Math.abs(s.bay - origin.bay), Math.abs(s.row - origin.row)];
    const less = !best || d[0] < bestD[0] || (d[0] === bestD[0] && (d[1] < bestD[1] || (d[1] === bestD[1] && (d[2] < bestD[2] || (d[2] === bestD[2] && cmp(s, best) < 0)))));
    if (less) {
      best = s;
      bestD = d;
    }
  }
  return best;
}

function modeSlot(counts: Record<string, number>, shelves: Record<string, ShelfGeom>): { slot: Slot; n: number } | null {
  const cmp = compareSlots(shelves);
  let best: { slot: Slot; n: number } | null = null;
  for (const k of Object.keys(counts).sort()) {
    const n = counts[k];
    const slot = parseSlotKey(k);
    if (!slot || !(n > 0) || !inGeometry(shelves, slot)) continue;
    if (!best || n > best.n || (n === best.n && cmp(slot, best.slot) < 0)) best = { slot, n };
  }
  return best;
}

function generate(input: AllocInput, ctx: AllocCtx): Raw[] {
  const out: Raw[] = [];
  const { shelves } = ctx;
  const loc = input.currentLoc;
  if (loc && inGeometry(shelves, loc)) {
    out.push({ slot: { shelfId: loc.shelfId, bay: loc.bay, row: loc.row }, rule: 'R1', base: BASE.R1, data: { date: loc.confirmedAt } });
  }
  const mem = ctx.titleMemory;
  if (mem) {
    const current = { ...mem.current };
    if (loc) {
      const k = slotKey(loc);
      if (current[k] > 0) current[k] -= 1;
    }
    const sib = modeSlot(current, shelves);
    if (sib) out.push({ slot: sib.slot, rule: 'R2', base: BASE.R2, data: { count: sib.n } });
    const home = mem.home && inGeometry(shelves, mem.home) ? mem.home : null;
    const top = modeSlot(mem.counts, shelves);
    const slot = home ?? top?.slot ?? null;
    if (slot) {
      out.push({ slot: { shelfId: slot.shelfId, bay: slot.bay, row: slot.row }, rule: 'R3', base: BASE.R3, data: { count: mem.counts[slotKey(slot)] } });
    }
  }
  out.push(...generateCallAndDept(input, ctx));
  return out;
}

/** (integer, fraction) comparison that ignores the cutter tail, so range edges are inclusive. */
function cmpNum(a: string, b: string): number {
  const ka = callKey(a);
  const kb = callKey(b);
  if (!ka || !kb) return 0;
  return ka[0] - kb[0] || (ka[1] < kb[1] ? -1 : ka[1] > kb[1] ? 1 : 0);
}

function firstFreeIn(shelves: Record<string, ShelfGeom>, shelfId: string, bay?: number): Slot | null {
  const g = shelves[shelfId];
  if (!g) return null;
  for (let b = bay ?? 1; b <= (bay ?? g.bays); b++) {
    for (let row = 1; row <= g.rows; row++) if (slotFree(shelves, { shelfId, bay: b, row }) > 0) return { shelfId, bay: b, row };
  }
  return null;
}

function rangeCandidate(input: AllocInput, ctx: AllocCtx): Raw | null {
  const { clean } = normalizeCallNo(input.callNoClean);
  const n = callNumber(callKey(clean) ? clean : null);
  if (!clean || n === null) return null;
  const cmp = compareSlots(ctx.shelves);
  let best: { r: ShelfRules['callRanges'][number]; width: number } | null = null;
  for (const r of ctx.rules.callRanges) {
    const lo = callNumber(r.from);
    const hi = callNumber(r.to);
    if (lo === null || hi === null || !inGeometry(ctx.shelves, { shelfId: r.shelfId, bay: r.bay, row: 1 })) continue;
    if (cmpNum(r.from, clean) > 0 || cmpNum(clean, r.to) > 0) continue;
    const width = hi - lo;
    if (!best || width < best.width || (width === best.width && cmp({ shelfId: r.shelfId, bay: r.bay, row: 1 }, { shelfId: best.r.shelfId, bay: best.r.bay, row: 1 }) < 0)) best = { r, width };
  }
  if (!best) return null;
  const { r, width } = best;
  const rows = ctx.shelves[r.shelfId].rows;
  const frac = width > 0 ? Math.min(1, Math.max(0, (n - callNumber(r.from)!) / width)) : 0;
  const row = Math.min(rows, 1 + Math.floor(frac * rows));
  return { slot: { shelfId: r.shelfId, bay: r.bay, row }, rule: 'R4', base: BASE.R4, data: { callNo: clean, rangeFrom: r.from, rangeTo: r.to, bay: r.bay } };
}

function neighbourCandidate(input: AllocInput, ctx: AllocCtx): Raw | null {
  const { clean } = normalizeCallNo(input.callNoClean);
  const n = callNumber(clean);
  if (!clean || n === null) return null;
  const usable = ctx.neighbours
    .filter((x) => callNumber(x.callNoClean) !== null && inGeometry(ctx.shelves, x.slot))
    .map((x) => ({ x, d: Math.abs(callNumber(x.callNoClean)! - n) }))
    .sort((a, b) => a.d - b.d || compareCall(a.x.callNoClean, b.x.callNoClean))
    .slice(0, 5);
  if (usable.length === 0) return null;
  const near = usable.slice(0, 2).map((u) => u.x);
  const counts = new Map<string, number>();
  near.forEach((x) => counts.set(slotKey(x.slot), (counts.get(slotKey(x.slot)) ?? 0) + 1));
  let pick = near[0];
  for (const x of near) if ((counts.get(slotKey(x.slot)) ?? 0) > (counts.get(slotKey(pick.slot)) ?? 0)) pick = x;
  const named = [...near].sort((a, b) => compareCall(a.callNoClean, b.callNoClean));
  return { slot: pick.slot, rule: 'R5', base: BASE.R5, data: { neighbours: named.map((x) => ({ callNoClean: x.callNoClean, title: x.title })) } };
}

function learnedCandidate(input: AllocInput, ctx: AllocCtx): Raw | null {
  const dept = input.primaryDept?.trim();
  const model = dept ? ctx.deptModel[dept.toUpperCase()] : undefined;
  if (!dept || !model) return null;
  const cmp = compareSlots(ctx.shelves);
  let total = 0;
  let top: { slot: Slot; n: number } | null = null;
  for (const k of Object.keys(model).sort()) {
    const m = /^(.+):B(\d+)$/.exec(k);
    const n = model[k];
    if (!m || !(n > 0)) continue;
    const slot = { shelfId: m[1], bay: parseInt(m[2], 10), row: 1 };
    if (!inGeometry(ctx.shelves, slot)) continue;
    total += n;
    if (!top || n > top.n || (n === top.n && cmp(slot, top.slot) < 0)) top = { slot, n };
  }
  if (!top || total === 0) return null;
  let rowPick: { row: number; free: number } | null = null;
  for (let row = 1; row <= ctx.shelves[top.slot.shelfId].rows; row++) {
    const free = slotFree(ctx.shelves, { ...top.slot, row });
    if (free > 0 && (!rowPick || free > rowPick.free)) rowPick = { row, free };
  }
  if (!rowPick) return null;
  const share = top.n / total;
  return { slot: { ...top.slot, row: rowPick.row }, rule: 'R6', base: BASE.R6 * share, data: { dept, share, bay: top.slot.bay } };
}

function defaultCandidate(input: AllocInput, ctx: AllocCtx): Raw | null {
  const dept = input.primaryDept?.trim();
  const listed = dept ? ctx.rules.deptDefault[dept.toUpperCase()] : undefined;
  const shelfIds = listed && listed.length ? listed : input.hintShelfId ? [input.hintShelfId] : [];
  for (const id of shelfIds) {
    const slot = firstFreeIn(ctx.shelves, id);
    if (slot) return { slot, rule: 'R7', base: BASE.R7, data: listed && dept ? { dept } : { shelfLabel: ctx.shelves[id].label } };
  }
  return null;
}

/** R4-R7 (call ranges, neighbours, learned department, department default). */
function generateCallAndDept(input: AllocInput, ctx: AllocCtx): Raw[] {
  return [rangeCandidate(input, ctx), neighbourCandidate(input, ctx), learnedCandidate(input, ctx), defaultCandidate(input, ctx)].filter((x): x is Raw => !!x);
}

function refFilter(ctx: AllocCtx): Filter {
  const { referencePolicy, referenceShelf, referenceRow } = ctx.rules;
  return referencePolicy === 'ref_shelf'
    ? (s) => s.shelfId === referenceShelf
    : (s) => s.shelfId === referenceShelf || s.row === referenceRow;
}

/** Applies the hard limits to one raw candidate; null when nothing eligible exists. */
function legalize(raw: Raw, input: AllocInput, ctx: AllocCtx): { slot: Slot; replaced: boolean } | null {
  const { shelves, rules } = ctx;
  const isRef = input.resourceType === 'reference';
  let target = raw.slot;
  let replaced = false;
  if (isRef) {
    const ok = refFilter(ctx);
    if (rules.referencePolicy === 'top_row_same_bay' && target.shelfId !== rules.referenceShelf) {
      const top = { shelfId: target.shelfId, bay: target.bay, row: rules.referenceRow };
      if (!sameSlot(top, target)) replaced = true;
      target = top;
      if (slotFree(shelves, target) <= 0) {
        const alt = nearestFree(shelves, target, (s) => s.shelfId === rules.referenceShelf);
        return alt ? { slot: alt, replaced: true } : null;
      }
      return { slot: target, replaced: false };
    }
    if (!ok(target) || slotFree(shelves, target) <= 0) {
      const alt = nearestFree(shelves, target, rules.referencePolicy === 'ref_shelf' ? ok : (s) => s.shelfId === rules.referenceShelf);
      if (!alt) return null;
      return { slot: alt, replaced: ok(target) && inGeometry(shelves, target) };
    }
    return { slot: target, replaced: false };
  }
  if (slotFree(shelves, target) > 0) return { slot: target, replaced };
  const alt = nearestFree(shelves, target, () => true);
  return alt ? { slot: alt, replaced: true } : null;
}

function fillOf(shelves: Record<string, ShelfGeom>, s: Slot): number {
  const g = shelves[s.shelfId];
  const e = g.slots[`B${String(s.bay).padStart(2, '0')}R${s.row}`];
  const cap = e ? e.cap : g.slotCapacity;
  return cap > 0 ? 1 - slotFree(shelves, s) / cap : 1;
}

export function suggest(input: AllocInput, ctx: AllocCtx): Suggestion {
  const { shelves, rules } = ctx;
  const cmp = compareSlots(shelves);
  const legal: { slot: Slot; rule: RuleId; base: number; reason: string }[] = [];
  for (const raw of generate(input, ctx)) {
    const l = legalize(raw, input, ctx);
    if (l) legal.push({ slot: l.slot, rule: raw.rule, base: raw.base, reason: reasonFor(raw.rule, raw.data, l.replaced ? FULL_SUFFIX : '') });
  }
  const isRef = input.resourceType === 'reference';
  const entrance = allSlotsInOrder(shelves)[0];
  const fallbackFilter: Filter = isRef ? refFilter(ctx) : () => true;
  if (entrance) {
    const s = nearestFree(shelves, entrance, fallbackFilter);
    if (s) legal.push({ slot: s, rule: 'R8', base: BASE.R8, reason: reasonFor('R8', {}) });
  }
  if (legal.length === 0) throw new NoFreeSpaceError();

  const bySlot = new Map<string, typeof legal>();
  for (const c of legal) {
    const k = slotKey(c.slot);
    bySlot.set(k, [...(bySlot.get(k) ?? []), c]);
  }
  const scored: Candidate[] = [];
  const agreeing = new Map<string, string[]>();
  for (const [k, list] of bySlot) {
    const real = list.filter((c) => c.rule !== 'R8').sort((a, b) => b.base - a.base);
    const lead = real[0] ?? list[0];
    const agree = real.length > 0 ? real.length - 1 : 0;
    const fill = fillOf(shelves, lead.slot);
    const score = Math.round((lead.base + 5 * agree - (fill > rules.nearFull ? 15 : 0)) * 100) / 100;
    scored.push({ slot: lead.slot, rule: lead.rule, score, reason: lead.reason, free: slotFree(shelves, lead.slot) });
    agreeing.set(k, real.slice(1).map((c) => c.reason));
  }
  scored.sort((a, b) => b.score - a.score || cmp(a.slot, b.slot));
  const best = scored[0];
  const alternatives = scored.slice(1, 1 + ALT_COUNT);
  const taken = new Set([best, ...alternatives].map((c) => slotKey(c.slot)));
  while (alternatives.length < ALT_COUNT) {
    const s = nearestFree(shelves, best.slot, fallbackFilter, taken);
    if (!s) break;
    taken.add(slotKey(s));
    alternatives.push({ slot: s, rule: 'R8', score: BASE.R8, reason: reasonFor('R8', {}), free: slotFree(shelves, s) });
  }
  return { best, alternatives, reasons: [best.reason, ...(agreeing.get(slotKey(best.slot)) ?? [])] };
}

/** Manual pick: the hinted bay when that row is free, else the lowest bay with a free slot in that row. */
export function resolveManualSlot(shelves: Record<string, ShelfGeom>, shelfId: string, row: number, bayHint?: number): Slot | null {
  const g = shelves[shelfId];
  if (!g || row < 1 || row > g.rows) return null;
  if (bayHint && slotFree(shelves, { shelfId, bay: bayHint, row }) > 0) return { shelfId, bay: bayHint, row };
  for (let bay = 1; bay <= g.bays; bay++) if (slotFree(shelves, { shelfId, bay, row }) > 0) return { shelfId, bay, row };
  return null;
}
