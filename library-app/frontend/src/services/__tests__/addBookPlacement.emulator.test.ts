import { FirestoreBookRepository } from '../firestoreAdapter';
import { SlotFullError } from '../shelf/shelfRepository';
import { shelfSlotKey } from '../shelf/slots';
import { adminCount, adminGet, adminSet, clearFirestore, createUser, signInAs } from '../../../tests/support/emulatorAuth';

const repo = new FirestoreBookRepository();
const slotsOf = (used: Record<string, number> = {}) => {
  const o: Record<string, { cap: number; used: number }> = {};
  for (let b = 1; b <= 3; b++) for (let r = 1; r <= 2; r++) o[shelfSlotKey(b, r)] = { cap: 2, used: used[shelfSlotKey(b, r)] ?? 0 };
  return o;
};
const shelf = (used: Record<string, number> = {}) =>
  adminSet('shelves', 'SH-A', { label: 'A', order: 1, bays: 3, rows: 2, slotCapacity: 2, zoneDepts: [], slots: slotsOf(used) });
const input = { title: 'New Book', author: 'X', category: 'Computer Science', shelfId: 'SH-A', row: 2, bay: 3 };
const slot = { shelfId: 'SH-A', bay: 3, row: 2 };

beforeAll(async () => {
  await createUser('admin@college.edu', { role: 'admin' });
});
beforeEach(async () => {
  await clearFirestore();
  await shelf();
  await adminSet('config', 'shelfRules', { v: 1, referencePolicy: 'ref_shelf', referenceShelf: 'SH-REF', referenceRow: 1, callRanges: [] });
  await adminSet('meta', 'accession', { next: 500 });
  await signInAs('admin@college.edu');
});

describe('addBook with placement', () => {
  it('creates copy + loc + slot used + event + counter in one commit', async () => {
    const b = await repo.addBook({ ...input, placement: { slot } });
    expect(b.id).toBe('LIB1:ACC-500');
    const stored = await adminGet('books', 'LIB1:ACC-500');
    expect(stored.loc).toMatchObject({ shelfId: 'SH-A', bay: 3, row: 2, source: 'manual' });
    expect([stored.shelfId, stored.row]).toEqual(['SH-A', 2]);
    expect((await adminGet('shelves', 'SH-A')).slots.B03R2.used).toBe(1);
    expect((await adminGet('meta', 'accession')).next).toBe(501);
    expect(await adminCount('locationEvents')).toBe(1);
  });

  it('into a full slot throws SlotFullError and the accession counter does not advance', async () => {
    await shelf({ B03R2: 2 });
    await expect(repo.addBook({ ...input, placement: { slot } })).rejects.toBeInstanceOf(SlotFullError);
    expect((await adminGet('meta', 'accession')).next).toBe(500);
    expect(await adminCount('books')).toBe(0);
    expect(await adminCount('locationEvents')).toBe(0);
    expect((await adminGet('shelves', 'SH-A')).slots.B03R2.used).toBe(2);
  });

  it('without placement still works as before (no loc, no slot change)', async () => {
    const b = await repo.addBook({ title: 'Legacy', author: 'Y', category: 'Computer Science', shelfId: 'SH-A', row: 1 });
    expect(b.id).toBe('LIB1:ACC-500');
    expect((await adminGet('books', 'LIB1:ACC-500')).loc).toBeNull();
    expect((await adminGet('shelves', 'SH-A')).slots.B03R2.used).toBe(0);
    expect(await adminCount('locationEvents')).toBe(0);
  });
});
