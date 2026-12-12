import { collection, doc, getDoc, getDocs, limit, orderBy, query, runTransaction, Transaction, DocumentReference } from 'firebase/firestore';
import { auth, db } from '../../config/firebase';
import { Book, Slot } from '../../types';
import { inGeometry, sameSlot, shelfSlotKey, slotKey } from './slots';
import { LocSource, PlacementReason, RangeSuggestion, SetupSummary, ShelfRules, Suggestion } from './types';

export class SlotFullError extends Error {
  slot: Slot;
  constructor(slot: Slot) {
    super(`Slot ${slotKey(slot)} is full`);
    this.name = 'SlotFullError';
    this.slot = slot;
  }
}
export class SlotOutsideGeometryError extends Error {
  constructor(slot: Slot) {
    super(`Slot ${slotKey(slot)} is outside the shelf layout`);
    this.name = 'SlotOutsideGeometryError';
  }
}
export class ReferenceSlotError extends Error {
  constructor(slot: Slot) {
    super(`Reference copies cannot be shelved at ${slotKey(slot)}`);
    this.name = 'ReferenceSlotError';
  }
}

export interface ConfirmArgs {
  copyId: string;
  slot: Slot;
  reason: PlacementReason;
  suggestion?: Suggestion | null;
  taskId?: string;
  overrideNote?: string;
  now?: string;
}

export interface PlacementResult {
  slot: Slot;
  source: LocSource;
  accepted: boolean;
  eventId: string;
  changed: boolean;
}

type Doc = Record<string, any>;
interface Snap<T = Doc> {
  ref: DocumentReference;
  data: T | null;
}

export interface PlacementState {
  copy: Book | null;
  isNew: boolean;
  copyRef: DocumentReference;
  shelves: Record<string, Snap>;
  title: Snap | null;
  task: Snap | null;
  rules: Partial<ShelfRules>;
}

const DEFAULT_RULES: Partial<ShelfRules> = { referencePolicy: 'ref_shelf', referenceShelf: 'SH-REF-1', referenceRow: 1 };

async function snap(tx: Transaction, ref: DocumentReference): Promise<Snap> {
  const s = await tx.get(ref);
  return { ref, data: s.exists() ? (s.data() as Doc) : null };
}

/** All reads of a placement (Firestore requires every read before the first write). */
export async function readPlacementState(tx: Transaction, args: ConfirmArgs, newCopy?: Book): Promise<PlacementState> {
  const copyRef = doc(db, 'books', args.copyId);
  const copy = newCopy ?? (await snap(tx, copyRef)).data;
  const shelves: Record<string, Snap> = {};
  const ids = new Set<string>([args.slot.shelfId]);
  const from = (copy as Book | null)?.loc;
  if (from && from.shelfId) ids.add(from.shelfId);
  for (const id of ids) shelves[id] = await snap(tx, doc(db, 'shelves', id));
  const titleId = (copy as Book | null)?.titleId;
  const title = titleId ? await snap(tx, doc(db, 'titles', titleId)) : null;
  const task = args.taskId ? await snap(tx, doc(db, 'reshelveTasks', args.taskId)) : null;
  const rules = (await snap(tx, doc(db, 'config', 'shelfRules'))).data as Partial<ShelfRules> | null;
  return { copy: (copy as Book | null) ?? null, isNew: !!newCopy, copyRef, shelves, title, task, rules: { ...DEFAULT_RULES, ...(rules ?? {}) } };
}

function refEligible(rules: Partial<ShelfRules>, s: Slot): boolean {
  return rules.referencePolicy === 'top_row_same_bay'
    ? s.shelfId === rules.referenceShelf || s.row === rules.referenceRow
    : s.shelfId === rules.referenceShelf;
}

const strip = <T extends Doc>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

function capOf(shelf: Doc, slot: Slot) {
  const e = shelf.slots?.[shelfSlotKey(slot.bay, slot.row)];
  return { cap: typeof e?.cap === 'number' ? e.cap : shelf.slotCapacity, used: typeof e?.used === 'number' ? e.used : 0 };
}

function updateMemory(prev: Doc | undefined, from: Slot | null, to: Slot, now: string) {
  const counts: Record<string, number> = { ...(prev?.counts ?? {}) };
  const current: Record<string, number> = { ...(prev?.current ?? {}) };
  const tk = slotKey(to);
  counts[tk] = (counts[tk] ?? 0) + 1;
  const top = Object.keys(counts).sort((a, b) => counts[b] - counts[a] || (a < b ? -1 : 1)).slice(0, 5);
  const trimmed: Record<string, number> = {};
  top.sort().forEach((k) => (trimmed[k] = counts[k]));
  if (from) {
    const fk = slotKey(from);
    if (current[fk] !== undefined) {
      current[fk] -= 1;
      if (current[fk] <= 0) delete current[fk];
    }
  }
  current[tk] = (current[tk] ?? 0) + 1;
  const keys = Object.keys(current).sort();
  const homeKey = keys.reduce((best, k) => (current[k] > current[best] ? k : best), keys[0]);
  const m = /^(.+):B(\d+):R(\d+)$/.exec(homeKey)!;
  return { home: { shelfId: m[1], bay: +m[2], row: +m[3] }, counts: trimmed, current, lastAt: now };
}

/** Writes everything for one placement. Call after readPlacementState in the same transaction. */
export function writePlacement(tx: Transaction, st: PlacementState, args: ConfirmArgs): PlacementResult {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in as an admin to place copies');
  const now = args.now ?? new Date().toISOString();
  const { slot } = args;
  const copy = st.copy;
  if (!copy) throw new Error('Book not found');

  if (st.task?.data?.status === 'done') {
    const fs = st.task.data.finalSlot as Slot | undefined;
    return { slot: fs ?? slot, source: 'manual', accepted: false, eventId: '', changed: false };
  }

  const toShelf = st.shelves[slot.shelfId]?.data;
  if (!toShelf || !inGeometry({ [slot.shelfId]: { ...(toShelf as any), shelfId: slot.shelfId } }, slot)) throw new SlotOutsideGeometryError(slot);
  if (copy.resourceType === 'reference' && !refEligible(st.rules, slot)) throw new ReferenceSlotError(slot);

  const fromLoc = copy.loc && copy.loc.shelfId ? ({ shelfId: copy.loc.shelfId, bay: copy.loc.bay, row: copy.loc.row } as Slot) : null;
  const changed = !fromLoc || !sameSlot(fromLoc, slot);
  if (changed && capOf(toShelf, slot).used >= capOf(toShelf, slot).cap) throw new SlotFullError(slot);

  const sug = args.suggestion ?? null;
  const source: LocSource = args.reason === 'audit' ? 'audit' : sug ? (sameSlot(sug.best.slot, slot) ? 'suggest' : 'override') : 'manual';
  const accepted = !!sug && args.reason !== 'audit' && sameSlot(sug.best.slot, slot);
  const loc = { shelfId: slot.shelfId, bay: slot.bay, row: slot.row, confirmedAt: now, confirmedBy: uid, source };

  const bookFields = { loc, shelfId: slot.shelfId, row: slot.row, lastSeenAt: now };
  if (st.isNew) tx.set(st.copyRef, strip({ ...(copy as Doc), ...bookFields }));
  else tx.update(st.copyRef, bookFields);

  if (changed) {
    const toKey = `slots.${shelfSlotKey(slot.bay, slot.row)}`;
    const fromShelf = fromLoc ? st.shelves[fromLoc.shelfId]?.data : null;
    const sameShelf = fromLoc && fromLoc.shelfId === slot.shelfId;
    const toUsed = capOf(toShelf, slot).used + 1;
    const fromUsed = fromLoc && fromShelf ? Math.max(0, capOf(fromShelf, fromLoc).used - 1) : null;
    if (sameShelf && fromUsed !== null) {
      tx.update(st.shelves[slot.shelfId].ref, { [`${toKey}.used`]: toUsed, [`slots.${shelfSlotKey(fromLoc!.bay, fromLoc!.row)}.used`]: fromUsed });
    } else {
      tx.update(st.shelves[slot.shelfId].ref, { [`${toKey}.used`]: toUsed });
      if (fromLoc && fromShelf && fromUsed !== null) {
        tx.update(st.shelves[fromLoc.shelfId].ref, { [`slots.${shelfSlotKey(fromLoc.bay, fromLoc.row)}.used`]: fromUsed });
      }
    }
  }

  if (st.title && copy.titleId) {
    const mem = updateMemory(changed ? st.title.data?.locMemory : { ...(st.title.data?.locMemory ?? {}) }, changed ? fromLoc : slot, slot, now);
    if (st.title.data) tx.update(st.title.ref, { locMemory: mem });
    else tx.set(st.title.ref, { locMemory: mem });
  }

  const eventRef = doc(collection(db, 'locationEvents'));
  tx.set(
    eventRef,
    strip({
      copyId: args.copyId,
      titleId: copy.titleId,
      callNo: copy.callNo,
      dept: copy.department,
      from: fromLoc,
      to: { shelfId: slot.shelfId, bay: slot.bay, row: slot.row },
      reason: args.reason,
      suggested: sug ? { slot: sug.best.slot, rule: sug.best.rule, score: sug.best.score } : undefined,
      accepted,
      overrideNote: args.overrideNote,
      actorUid: uid,
      at: now
    })
  );
  if (st.task?.data) tx.update(st.task.ref, { status: 'done', doneAt: now, doneBy: uid, finalSlot: { shelfId: slot.shelfId, bay: slot.bay, row: slot.row } });
  return { slot, source, accepted, eventId: eventRef.id, changed };
}

export async function confirmPlacement(args: ConfirmArgs): Promise<PlacementResult> {
  return runTransaction(db, async (tx) => writePlacement(tx, await readPlacementState(tx, args), args));
}

export class StaleSuggestionError extends Error {
  constructor() {
    super('This suggestion is out of date. The shelf rules changed since it was made.');
    this.name = 'StaleSuggestionError';
  }
}

const SUGGESTIONS = ['shelfModel', 'suggestions'] as const;

function mark(items: RangeSuggestion[], id: string, status: RangeSuggestion['status']): RangeSuggestion[] {
  return items.map((i) => (i.id === id ? { ...i, status } : i));
}

/** Admin tap: moves one call range to the suggested bay. Only when the stored range still matches what was suggested. */
export async function applyRangeSuggestion(s: RangeSuggestion): Promise<void> {
  const rulesRef = doc(db, 'config', 'shelfRules');
  const sugRef = doc(db, ...SUGGESTIONS);
  await runTransaction(db, async (tx) => {
    const rules = await tx.get(rulesRef);
    const sugs = await tx.get(sugRef);
    const data = rules.exists() ? (rules.data() as Doc) : null;
    const cur = data?.callRanges?.[s.rangeIndex];
    if (!data || !cur || cur.shelfId !== s.from.shelfId || cur.bay !== s.from.bay || cur.from !== s.from.fromCall || cur.to !== s.from.toCall) {
      throw new StaleSuggestionError();
    }
    const callRanges = (data.callRanges as Doc[]).map((r, i) => (i === s.rangeIndex ? { ...r, shelfId: s.to.shelfId, bay: s.to.bay } : r));
    tx.update(rulesRef, { callRanges, v: (data.v ?? 0) + 1 });
    const items = ((sugs.data() as Doc | undefined)?.items ?? []) as RangeSuggestion[];
    tx.set(sugRef, { ...(sugs.data() ?? {}), items: mark(items, s.id, 'applied') });
  });
}

export async function dismissSuggestion(id: string): Promise<void> {
  const sugRef = doc(db, ...SUGGESTIONS);
  await runTransaction(db, async (tx) => {
    const sugs = await tx.get(sugRef);
    if (!sugs.exists()) return;
    const items = ((sugs.data() as Doc).items ?? []) as RangeSuggestion[];
    tx.set(sugRef, { ...(sugs.data() as Doc), items: mark(items, id, 'dismissed') });
  });
}

/** Everything the admin Setup panel shows: 7 shelf docs, the suggestions doc and the latest placement run. */
export async function loadSetupSummary(): Promise<SetupSummary> {
  const [shelfSnap, sugSnap, runSnap] = await Promise.all([
    getDocs(collection(db, 'shelves')),
    getDoc(doc(db, ...SUGGESTIONS)),
    getDocs(query(collection(db, 'placementRuns'), orderBy('createdAt', 'desc'), limit(1)))
  ]);
  const shelves = shelfSnap.docs
    .map((d) => ({ ...(d.data() as Doc), id: d.id }) as Doc)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map((d) => {
      const placed = Object.values((d.slots ?? {}) as Record<string, { used?: number }>).reduce((n, v) => n + (v.used ?? 0), 0);
      const capacity = d.bays * d.rows * d.slotCapacity;
      return {
        id: d.id, label: d.label ?? d.id, bays: d.bays, rows: d.rows, slotCapacity: d.slotCapacity,
        placed, capacity, fillPct: capacity ? Math.round((placed / capacity) * 1000) / 10 : 0
      };
    });
  const suggestions = ((sugSnap.exists() ? (sugSnap.data() as Doc).items : []) ?? []) as RangeSuggestion[];
  const run = runSnap.docs[0];
  return { shelves, suggestions: suggestions.filter((x) => x.status === 'open'), lastRun: run ? { id: run.id, ...(run.data() as Doc) } : null };
}
