import { commitAudit, diffAudit, loadSlotCopies } from '../shelfAudit';
import { shelfSlotKey } from '../slots';
import { adminGet, adminSet, clearFirestore, createUser, signInAs } from '../../../../tests/support/emulatorAuth';

const slotsOf = (used: Record<string, number>, cap = 3) => {
  const o: Record<string, { cap: number; used: number }> = {};
  for (let b = 1; b <= 3; b++) for (let r = 1; r <= 2; r++) o[shelfSlotKey(b, r)] = { cap, used: used[shelfSlotKey(b, r)] ?? 0 };
  return o;
};
const shelf = (used: Record<string, number> = {}) =>
  adminSet('shelves', 'SH-A', { label: 'A', order: 1, bays: 3, rows: 2, slotCapacity: 3, zoneDepts: [], slots: slotsOf(used) });
const A = (bay: number, row: number) => ({ shelfId: 'SH-A', bay, row });
const copy = (acc: number, loc: ReturnType<typeof A> | null) =>
  adminSet('books', `LIB1:ACC-${acc}`, { accNo: acc, titleId: `T${acc}`, title: `Book ${acc}`, department: 'CSE', status: 'on_shelf', resourceType: 'issuable', shelfId: 'SH-A', row: 1, loc: loc ? { ...loc, source: 'seed' } : null });
const id = (n: number) => `LIB1:ACC-${n}`;

beforeAll(async () => {
  await createUser('admin@college.edu', { role: 'admin' });
});
beforeEach(async () => {
  await clearFirestore();
  await shelf({ B01R1: 2, B02R1: 1 });
  await adminSet('config', 'shelfRules', { v: 1, referencePolicy: 'ref_shelf', referenceShelf: 'SH-REF', referenceRow: 1, callRanges: [] });
  await copy(1, A(1, 1));
  await copy(2, A(1, 1));
  await copy(3, A(2, 1)); // stray copy recorded elsewhere
  await signInAs('admin@college.edu');
});

describe('shelf audit', () => {
  it('loadSlotCopies returns only the copies recorded in that slot, ordered by accession', async () => {
    const got = await loadSlotCopies(A(1, 1));
    expect(got.map((b) => b.id)).toEqual([id(1), id(2)]);
  });

  it('the slot query is one limited read (50 even if the records overfill the slot)', async () => {
    for (let n = 10; n < 65; n++) await copy(n, A(3, 2));
    expect(await loadSlotCopies(A(3, 2))).toHaveLength(50);
  });

  it('commitAudit sets lastSeenAt only on present copies', async () => {
    const diff = diffAudit([{ id: id(1), title: 'a' }, { id: id(2), title: 'b' }], ['1']);
    const res = await commitAudit(A(1, 1), diff, { moveExtras: [], now: '2026-12-12T00:00:00.000Z' });
    expect(res).toEqual({ seen: 1, moved: [], failed: [] });
    expect((await adminGet('books', id(1))).lastSeenAt).toBe('2026-12-12T00:00:00.000Z');
    expect((await adminGet('books', id(2))).lastSeenAt).toBeUndefined();
  });

  it('Move record here relocates a copy with source audit and updates both slot counters', async () => {
    const diff = diffAudit([{ id: id(1), title: 'a' }, { id: id(2), title: 'b' }], ['1', '2', '3']);
    const res = await commitAudit(A(1, 1), diff, { moveExtras: [id(3)], now: '2026-12-12T00:00:00.000Z' });
    expect(res.moved).toEqual([id(3)]);
    expect((await adminGet('books', id(3))).loc).toMatchObject({ ...A(1, 1), source: 'audit' });
    const s = (await adminGet('shelves', 'SH-A')).slots;
    expect([s.B01R1.used, s.B02R1.used]).toEqual([3, 0]);
  });

  it('an extra into a full slot is reported failed while the others are still saved', async () => {
    await shelf({ B01R1: 3 });
    await copy(4, A(2, 1));
    const diff = diffAudit([{ id: id(1), title: 'a' }], ['1', '3', '4']);
    const res = await commitAudit(A(1, 1), diff, { moveExtras: [id(3), id(4)], now: '2026-12-12T00:00:00.000Z' });
    expect(res.seen).toBe(1);
    expect(res.moved).toEqual([]);
    expect(res.failed.map((f) => f.id)).toEqual([id(3), id(4)]);
    expect((await adminGet('books', id(1))).lastSeenAt).toBe('2026-12-12T00:00:00.000Z');
    expect((await adminGet('books', id(3))).loc).toMatchObject(A(2, 1));
  });

  it('only extras that were in the diff can be moved', async () => {
    const diff = diffAudit([{ id: id(1), title: 'a' }], ['1']);
    const res = await commitAudit(A(1, 1), diff, { moveExtras: [id(3)] });
    expect(res.moved).toEqual([]);
    expect((await adminGet('books', id(3))).loc).toMatchObject(A(2, 1));
  });
});
