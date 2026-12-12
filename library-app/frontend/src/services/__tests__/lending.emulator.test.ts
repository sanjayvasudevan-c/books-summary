import http from 'http';
import { FirestoreLendingRepository } from '../firestoreAdapter';
import { Book } from '../../types';
import { createUser, signInAs, adminSet, adminGet, adminCount } from '../../../tests/support/emulatorAuth';

const repo = new FirestoreLendingRepository();

const mkBook = (id: string, extra: Partial<Book> = {}): Book =>
  ({
    id,
    title: `Title ${id}`,
    author: 'Author',
    category: 'Computer Science',
    shelfId: 'SH-CS-1',
    row: 1,
    status: 'on_shelf',
    ...extra
  } as unknown as Book);

const A = { id: 'STU-1', name: 'Alice' };
const B = { id: 'STU-2', name: 'Bob' };

// jest-expo replaces global fetch with a stub, so use node:http for the emulator REST reset.
function clearAll(): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: '127.0.0.1',
        port: 8080,
        method: 'DELETE',
        path: '/emulator/v1/projects/demo-library/databases/(default)/documents'
      },
      (res) => {
        res.resume();
        res.on('end', () =>
          res.statusCode && res.statusCode < 300 ? resolve() : reject(new Error(`clear failed ${res.statusCode}`))
        );
      }
    );
    req.on('error', reject);
    req.end();
  });
}
// Privileged (rules-bypassing) seeding and assertions, independent of who is signed in.
const seed = (b: Book) => adminSet('books', b.id, b as unknown as Record<string, unknown>);
const get = adminGet;
const count = adminCount;

const ADMIN_EMAIL = 'admin@college.edu';
const ALICE_EMAIL = 'alice@college.edu';
const BOB_EMAIL = 'bob@college.edu';
const asAdmin = () => signInAs(ADMIN_EMAIL);
const asAlice = () => signInAs(ALICE_EMAIL);
const asBob = () => signInAs(BOB_EMAIL);

beforeAll(async () => {
  await createUser(ADMIN_EMAIL, { role: 'admin' });
  await createUser(ALICE_EMAIL);
  await createUser(BOB_EMAIL);
});

beforeEach(async () => {
  await clearAll();
  await seed(mkBook('LIB1:CS01-1'));
});

describe('lending (Firestore emulator)', () => {
  // Student submits, admin approves: switch the signed-in user like the real app would.
  async function aliceRequests() {
    await asAlice();
    return repo.submitBorrowRequest(mkBook('LIB1:CS01-1'), A.id, A.name);
  }

  it('borrow request then approve', async () => {
    const req = await aliceRequests();
    await asAdmin();
    const loan = await repo.approveBorrowRequest(req.id);
    expect(loan?.status).toBe('active');
    const book = await get('books', 'LIB1:CS01-1');
    expect(book.status).toBe('borrowed');
    expect(book.unavailableUntil).toBeTruthy();
    expect(book.currentOwner.studentId).toBe(A.id);
    const issue = new Date(loan!.issueDate).getTime();
    const due = new Date(loan!.dueDate).getTime();
    const days = Math.round((due - issue) / 86400000);
    expect(days).toBe(14);
    const r = await get('activeRequests', req.id);
    expect(r.status).toBe('approved');
    expect(r.loanId).toBe(loan!.loanId);
  });

  it('double approve creates exactly one loan', async () => {
    const req = await aliceRequests();
    await asAdmin();
    expect(await repo.approveBorrowRequest(req.id)).not.toBeNull();
    expect(await repo.approveBorrowRequest(req.id)).toBeNull();
    expect(await count('loans')).toBe(1);
  });

  it('approve fails when copy left the shelf', async () => {
    const req = await aliceRequests();
    await adminSet('books', 'LIB1:CS01-1', { status: 'borrowed' }, true);
    await asAdmin();
    await expect(repo.approveBorrowRequest(req.id)).rejects.toThrow(/no longer available/);
    expect(await count('loans')).toBe(0);
  });

  it('two students requesting one copy', async () => {
    const first = await aliceRequests();
    await asBob();
    await expect(repo.submitBorrowRequest(mkBook('LIB1:CS01-1'), B.id, B.name)).rejects.toThrow(
      /Another student already has a pending/
    );
    await asAlice();
    const again = await repo.submitBorrowRequest(mkBook('LIB1:CS01-1'), A.id, A.name);
    expect(again.id).toBe(first.id);
    expect(await count('activeRequests')).toBe(1);
  });

  async function borrowed() {
    const req = await aliceRequests();
    await asAdmin();
    return (await repo.approveBorrowRequest(req.id))!;
  }

  it('return request then confirm', async () => {
    const loan = await borrowed();
    await asAlice();
    const ret = await repo.submitReturnRequest(loan.loanId);
    expect(ret?.type).toBe('return');
    expect((await get('books', 'LIB1:CS01-1')).status).toBe('return_pending');
    expect((await get('loans', loan.loanId)).status).toBe('return_pending');

    await asAdmin();
    expect(await repo.confirmReturnRequest(ret!.id, 'Dr. Rao')).toBe(true);
    const book = await get('books', 'LIB1:CS01-1');
    expect(book.status).toBe('on_shelf');
    expect(book.currentOwner).toBeNull();
    expect(book.unavailableUntil).toBeUndefined();
    const l = await get('loans', loan.loanId);
    expect(l.status).toBe('returned');
    expect(l.returnApprovedBy).toBe('Dr. Rao');
  });

  it('decline return restores active/borrowed', async () => {
    const loan = await borrowed();
    await asAlice();
    const ret = await repo.submitReturnRequest(loan.loanId);
    await asAdmin();
    expect(await repo.declineReturnRequest(ret!.id)).toBe(true);
    expect((await get('loans', loan.loanId)).status).toBe('active');
    expect((await get('books', 'LIB1:CS01-1')).status).toBe('borrowed');
    expect((await get('activeRequests', ret!.id)).status).toBe('rejected');
  });

  it('decline borrow sets request rejected, book untouched', async () => {
    const req = await aliceRequests();
    await asAdmin();
    expect(await repo.declineBorrowRequest(req.id)).toBe(true);
    expect((await get('activeRequests', req.id)).status).toBe('rejected');
    expect((await get('books', 'LIB1:CS01-1')).status).toBe('on_shelf');
  });

  it('concurrent submits from one student create exactly one request', async () => {
    await asAlice();
    const [r1, r2] = await Promise.all([
      repo.submitBorrowRequest(mkBook('LIB1:CS01-1'), A.id, A.name),
      repo.submitBorrowRequest(mkBook('LIB1:CS01-1'), A.id, A.name)
    ]);
    expect(r1.id).toBe(r2.id);
    expect(await count('activeRequests')).toBe(1);
  });

  it('stamps studentUid on request, loan and return request', async () => {
    const { uid } = await asAlice();
    const req = await repo.submitBorrowRequest(mkBook('LIB1:CS01-1'), A.id, A.name);
    expect(req.studentUid).toBe(uid);
    expect((await get('activeRequests', req.id)).studentUid).toBe(uid);
    await asAdmin();
    const loan = await repo.approveBorrowRequest(req.id);
    expect(loan!.studentUid).toBe(uid);
    expect((await get('loans', loan!.loanId)).studentUid).toBe(uid);
    await asAlice();
    const ret = await repo.submitReturnRequest(loan!.loanId);
    expect(ret!.studentUid).toBe(uid);
  });

  it('decline on an approved or missing request changes nothing', async () => {
    const req = await aliceRequests();
    await asAdmin();
    await repo.approveBorrowRequest(req.id);
    expect(await repo.declineBorrowRequest(req.id)).toBe(false);
    expect((await get('activeRequests', req.id)).status).toBe('approved');
    expect(await repo.declineBorrowRequest('REQ-NOPE')).toBe(false);
  });

  it('approve and decline release the borrow lock', async () => {
    const req = await aliceRequests();
    expect(await get('borrowLocks', 'LIB1:CS01-1')).toBeTruthy();
    await asAdmin();
    await repo.declineBorrowRequest(req.id);
    expect(await get('borrowLocks', 'LIB1:CS01-1')).toBeUndefined();
    await asBob();
    const again = await repo.submitBorrowRequest(mkBook('LIB1:CS01-1'), B.id, B.name);
    expect(again.status).toBe('pending');
    await asAdmin();
    await repo.approveBorrowRequest(again.id);
    expect(await get('borrowLocks', 'LIB1:CS01-1')).toBeUndefined();
  });

  it('student queries return only the caller own loans', async () => {
    const loan = await borrowed(); // alice's loan
    await seed(mkBook('LIB1:CS01-2'));
    await asBob();
    const reqB = await repo.submitBorrowRequest(mkBook('LIB1:CS01-2'), B.id, B.name);
    await asAdmin();
    await repo.approveBorrowRequest(reqB.id);
    await asAlice();
    const mine = await repo.getUserActiveLoans(B.id); // argument for another student is ignored
    expect(mine.map((l) => l.loanId)).toEqual([loan.loanId]);
  });
});
