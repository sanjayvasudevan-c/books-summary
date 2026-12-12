import { Slot } from '../../../../types';
import { AllocCtx, AllocInput, ShelfGeom, ShelfRules } from '../../types';
import { shelfSlotKey } from '../../slots';

export const S = (shelfId: string, bay: number, row: number): Slot => ({ shelfId, bay, row });

/** Two shelves A (order 1) and B (order 2, the reference shelf); `used` keys look like 'A:B1:R2'. */
export function mkShelves(opts: { bays?: number; rows?: number; cap?: number; used?: Record<string, number> } = {}): Record<string, ShelfGeom> {
  const { bays = 3, rows = 3, cap = 4, used = {} } = opts;
  const out: Record<string, ShelfGeom> = {};
  [['A', 1], ['B', 2]].forEach(([id, order]) => {
    const slots: ShelfGeom['slots'] = {};
    for (let b = 1; b <= bays; b++) for (let r = 1; r <= rows; r++) slots[shelfSlotKey(b, r)] = { cap, used: used[`${id}:B${b}:R${r}`] ?? 0 };
    out[id as string] = { shelfId: id as string, label: `Shelf ${id}`, order: order as number, bays, rows, slotCapacity: cap, zoneDepts: [], slots };
  });
  return out;
}

export const fullShelf = (id: string, bays = 3, rows = 3, cap = 4): Record<string, number> => {
  const u: Record<string, number> = {};
  for (let b = 1; b <= bays; b++) for (let r = 1; r <= rows; r++) u[`${id}:B${b}:R${r}`] = cap;
  return u;
};

export const baseRules = (over: Partial<ShelfRules> = {}): ShelfRules => ({
  v: 1,
  deptDefault: { CSE: ['A'] },
  callRanges: [],
  referencePolicy: 'ref_shelf',
  referenceShelf: 'B',
  referenceRow: 1,
  fillTarget: 0.8,
  nearFull: 0.9,
  bulkCopyThreshold: 40,
  textbookBank: { enabled: false, shelfId: null },
  ...over
});

export function mkCtx(over: Partial<AllocCtx> & { shelvesOpts?: Parameters<typeof mkShelves>[0] } = {}): AllocCtx {
  const { shelvesOpts, ...rest } = over;
  return { rules: baseRules(), shelves: mkShelves(shelvesOpts), titleMemory: null, neighbours: [], deptModel: {}, ...rest };
}

export const mkInput = (over: Partial<AllocInput> = {}): AllocInput => ({
  copyId: 'LIB1:ACC-1', titleId: 'T1', resourceType: 'issuable', ...over
});
