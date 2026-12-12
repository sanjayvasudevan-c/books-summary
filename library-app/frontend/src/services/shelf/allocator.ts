import { Slot } from '../../types';
import { reasonFor, FULL_SUFFIX, ReasonData } from './reasons';
import { allSlotsInOrder, compareSlots, inGeometry, parseSlotKey, sameSlot, slotFree, slotKey } from './slots';
import { AllocCtx, AllocInput, Candidate, RuleId, ShelfGeom, Suggestion } from './types';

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

/** R4-R7 (call ranges, neighbours, learned department, department default). */
function generateCallAndDept(_input: AllocInput, _ctx: AllocCtx): Raw[] {
  return [];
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
    const score = lead.base + 5 * agree - (fill > rules.nearFull ? 15 : 0);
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
