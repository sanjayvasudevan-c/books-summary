import { Slot } from '../../types';
import { ShelfGeom, SlotKey } from './types';

export const slotKey = (s: Slot): SlotKey => `${s.shelfId}:B${s.bay}:R${s.row}` as SlotKey;

export const shelfSlotKey = (bay: number, row: number): string => `B${String(bay).padStart(2, '0')}R${row}`;

export function parseSlotKey(k: string): Slot | null {
  const m = /^(.+):B(\d+):R(\d+)$/.exec(k);
  if (!m) return null;
  const bay = parseInt(m[2], 10);
  const row = parseInt(m[3], 10);
  if (bay < 1 || row < 1) return null;
  return { shelfId: m[1], bay, row };
}

export const sameSlot = (a: Slot, b: Slot): boolean => a.shelfId === b.shelfId && a.bay === b.bay && a.row === b.row;

/** Free copies in a slot; outside the geometry is 0, a missing counter entry is a fully free slot. */
export function slotFree(shelves: Record<string, ShelfGeom>, s: Slot): number {
  const g = shelves[s.shelfId];
  if (!g || s.bay < 1 || s.bay > g.bays || s.row < 1 || s.row > g.rows) return 0;
  const e = g.slots[shelfSlotKey(s.bay, s.row)];
  const cap = e ? e.cap : g.slotCapacity;
  return Math.max(0, cap - (e ? e.used : 0));
}

export const compareSlots = (shelves: Record<string, ShelfGeom>) => (a: Slot, b: Slot): number =>
  (shelves[a.shelfId]?.order ?? 1e9) - (shelves[b.shelfId]?.order ?? 1e9) ||
  (a.shelfId < b.shelfId ? -1 : a.shelfId > b.shelfId ? 1 : 0) ||
  a.bay - b.bay ||
  a.row - b.row;

export function allSlotsInOrder(shelves: Record<string, ShelfGeom>): Slot[] {
  const out: Slot[] = [];
  for (const g of Object.values(shelves).sort((x, y) => x.order - y.order)) {
    for (let bay = 1; bay <= g.bays; bay++) for (let row = 1; row <= g.rows; row++) out.push({ shelfId: g.shelfId, bay, row });
  }
  return out;
}

export function inGeometry(shelves: Record<string, ShelfGeom>, s: Slot): boolean {
  const g = shelves[s.shelfId];
  return !!g && s.bay >= 1 && s.bay <= g.bays && s.row >= 1 && s.row <= g.rows;
}
