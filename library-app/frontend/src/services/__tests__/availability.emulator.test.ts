import { FirestoreLendingRepository } from '../firestoreAdapter';
import { Book } from '../../types';
import { adminGet, adminSet, clearFirestore, createUser, signInAs } from '../../../tests/support/emulatorAuth';
import { getAvailability, invalidateAvailability } from '../availabilityRepository';

const repo = new FirestoreLendingRepository();

const copy = (acc: number, over: Partial<Book> = {}) =>
  ({
    id: `LIB1:ACC-${acc}`, accNo: acc, titleId: 'T1', title: 'Algo', author: 'Cormen', category: 'Computer Science',
    shelfId: 'SH-CS-1', row: 1, status: 'on_shelf', resourceType: 'issuable', availDept: 'cse', ...over
  }) as unknown as Book;
const seed = (b: Book) => adminSet('books', b.id, b as unknown as Record<string, unknown>);

beforeAll(async () => {
  await createUser('admin@college.edu', { role: 'admin' });
  await createUser('alice@college.edu');
});
beforeEach(async () => {
  await clearFirestore();
  invalidateAvailability();
  await adminSet('availability', 'cse', { counts: { T1: 2 }, backOn: {} });
  await seed(copy(1));
  await seed(copy(2));
});

async function request(c: Book) {
  await signInAs('alice@college.edu');
  return repo.submitBorrowRequest(c, 'STU-1', 'Alice');
}

describe('availability inside lending transactions', () => {
  it('approve decrements, last copy sets backOn, return increments and clears backOn', async () => {
    const r1 = await request(copy(1));
    const r2 = await request(copy(2));
    await signInAs('admin@college.edu');
    await repo.approveBorrowRequest(r1.id);
    let a = await adminGet('availability', 'cse');
    expect(a.counts.T1).toBe(1);
    expect(Object.keys(a.backOn)).toEqual([]);
    const loan2 = (await repo.approveBorrowRequest(r2.id))!;
    a = await adminGet('availability', 'cse');
    expect(a.counts.T1).toBe(0);
    expect(a.backOn.T1).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    await signInAs('alice@college.edu');
    const ret = (await repo.submitReturnRequest(loan2.loanId))!;
    await signInAs('admin@college.edu');
    await repo.confirmReturnRequest(ret.id, 'Dr. Rao');
    a = await adminGet('availability', 'cse');
    expect(a.counts.T1).toBe(1);
    expect(a.backOn.T1).toBeUndefined();
  });

  it('two concurrent approvals of different copies lose no decrement and never go negative', async () => {
    const r1 = await request(copy(1));
    const r2 = await request(copy(2));
    await signInAs('admin@college.edu');
    await Promise.all([repo.approveBorrowRequest(r1.id), repo.approveBorrowRequest(r2.id)]);
    expect((await adminGet('availability', 'cse')).counts.T1).toBe(0);
  });

  it('count is floored at zero when the availability doc was stale', async () => {
    await adminSet('availability', 'cse', { counts: { T1: 0 }, backOn: {} });
    const r1 = await request(copy(1));
    await signInAs('admin@college.edu');
    await repo.approveBorrowRequest(r1.id);
    expect((await adminGet('availability', 'cse')).counts.T1).toBe(0);
  });

  it('a reference copy cannot be requested and creates no request or lock', async () => {
    await seed(copy(3, { resourceType: 'reference' }));
    await signInAs('alice@college.edu');
    await expect(repo.submitBorrowRequest(copy(3), 'STU-1', 'Alice')).rejects.toThrow(/Reference copies cannot be borrowed/);
    expect(await adminGet('borrowLocks', 'LIB1:ACC-3')).toBeUndefined();
  });

  it('approve refuses a reference copy even if a request slipped in', async () => {
    const r1 = await request(copy(1));
    await adminSet('books', copy(1).id, { resourceType: 'reference' }, true);
    await signInAs('admin@college.edu');
    await expect(repo.approveBorrowRequest(r1.id)).rejects.toThrow(/Reference copies cannot be borrowed/);
  });

  it('legacy copies without titleId/availDept leave availability untouched', async () => {
    await adminSet('books', 'LIB1:CS01-1', { id: 'LIB1:CS01-1', title: 'Old', author: 'x', category: 'CS', shelfId: 'SH-CS-1', row: 1, status: 'on_shelf' });
    await signInAs('alice@college.edu');
    const r = await repo.submitBorrowRequest({ id: 'LIB1:CS01-1' } as Book, 'STU-1', 'Alice');
    await signInAs('admin@college.edu');
    await repo.approveBorrowRequest(r.id);
    expect((await adminGet('availability', 'cse')).counts.T1).toBe(2);
  });

  it('a missing availability doc does not break the lending transaction', async () => {
    await adminSet('books', 'LIB1:ACC-9', { ...(copy(9) as object), availDept: 'newdept' });
    const r = await request(copy(9));
    await signInAs('admin@college.edu');
    await expect(repo.approveBorrowRequest(r.id)).resolves.toBeTruthy();
    expect((await adminGet('availability', 'newdept')).counts.T1).toBe(0);
  });

  it('invalidates the memoised availability after a lending write', async () => {
    await getAvailability('cse', Date.now());
    const r1 = await request(copy(1));
    await signInAs('admin@college.edu');
    await repo.approveBorrowRequest(r1.id);
    expect((await getAvailability('cse')).counts.T1).toBe(1);
  });
});
