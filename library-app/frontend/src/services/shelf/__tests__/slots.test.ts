import { allSlotsInOrder, compareSlots, parseSlotKey, sameSlot, shelfSlotKey, slotFree, slotKey } from '../slots';
import { ShelfGeom } from '../types';

const geom = (shelfId: string, order: number, over: Partial<ShelfGeom> = {}): ShelfGeom => ({
  shelfId, label: shelfId, order, bays: 2, rows: 2, slotCapacity: 3, zoneDepts: [], slots: {}, ...over
});
const shelves = { A: geom('A', 1), B: geom('B', 2) };

describe('slots', () => {
  it('slotKey and parseSlotKey round trip', () => {
    const s = { shelfId: 'SH-CS-1', bay: 4, row: 2 };
    expect(slotKey(s)).toBe('SH-CS-1:B4:R2');
    expect(parseSlotKey('SH-CS-1:B4:R2')).toEqual(s);
  });
  it('parseSlotKey rejects bad input', () => {
    expect(parseSlotKey('x')).toBeNull();
    expect(parseSlotKey('SH:B0:R1')).toBeNull();
  });
  it('shelfSlotKey pads the bay', () => expect(shelfSlotKey(3, 2)).toBe('B03R2'));
  it('slotFree: missing entry is fully free, used>cap clamps to 0, outside geometry is 0', () => {
    expect(slotFree(shelves, { shelfId: 'A', bay: 1, row: 1 })).toBe(3);
    const g = { A: geom('A', 1, { slots: { B01R1: { cap: 3, used: 5 }, B01R2: { cap: 3, used: 1 } } }) };
    expect(slotFree(g, { shelfId: 'A', bay: 1, row: 1 })).toBe(0);
    expect(slotFree(g, { shelfId: 'A', bay: 1, row: 2 })).toBe(2);
    expect(slotFree(g, { shelfId: 'A', bay: 3, row: 1 })).toBe(0);
    expect(slotFree(g, { shelfId: 'Z', bay: 1, row: 1 })).toBe(0);
  });
  it('compareSlots orders by shelf order, bay, row', () => {
    const c = compareSlots(shelves);
    const list = [
      { shelfId: 'B', bay: 1, row: 1 }, { shelfId: 'A', bay: 2, row: 1 }, { shelfId: 'A', bay: 1, row: 2 }, { shelfId: 'A', bay: 1, row: 1 }
    ];
    expect(list.sort(c).map(slotKey)).toEqual(['A:B1:R1', 'A:B1:R2', 'A:B2:R1', 'B:B1:R1']);
  });
  it('allSlotsInOrder enumerates every slot and sameSlot compares', () => {
    expect(allSlotsInOrder(shelves)).toHaveLength(8);
    expect(sameSlot({ shelfId: 'A', bay: 1, row: 1 }, { shelfId: 'A', bay: 1, row: 1 })).toBe(true);
    expect(sameSlot({ shelfId: 'A', bay: 1, row: 1 }, { shelfId: 'A', bay: 1, row: 2 })).toBe(false);
  });
});
