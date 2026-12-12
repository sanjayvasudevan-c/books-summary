import { formatSlot } from '../shelfUtils';

describe('formatSlot', () => {
  it('prints shelf, bay and row', () => {
    expect(formatSlot({ shelfId: 'SH-CS-1', bay: 4, row: 2 })).toBe('North Shelf 1 · Bay 4 · Row 2');
  });
  it('falls back to the shelf id for an unknown shelf', () => {
    expect(formatSlot({ shelfId: 'SH-ZZ', bay: 1, row: 1 })).toBe('SH-ZZ · Bay 1 · Row 1');
  });
});
