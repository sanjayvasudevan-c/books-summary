import http from 'http';
import { doc, setDoc, getDoc, getDocs, collection } from 'firebase/firestore';
import { db } from '../../config/firebase';
import { FirestoreLendingRepository } from '../firestoreAdapter';
import { Book } from '../../types';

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
const seed = (b: Book) => setDoc(doc(db, 'books', b.id), b);
const get = async (col: string, id: string) => (await getDoc(doc(db, col, id))).data() as any;
const count = async (col: string) => (await getDocs(collection(db, col))).size;

beforeEach(async () => {
  await clearAll();
  await seed(mkBook('LIB1:CS01-1'));
});

describe('lending (Firestore emulator)', () => {
  it('borrow request then approve', async () => {
    const req = await repo.submitBorrowRequest(mkBook('LIB1:CS01-1'), A.id, A.name);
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
    const req = await repo.submitBorrowRequest(mkBook('LIB1:CS01-1'), A.id, A.name);
    expect(await repo.approveBorrowRequest(req.id)).not.toBeNull();
    expect(await repo.approveBorrowRequest(req.id)).toBeNull();
    expect(await count('loans')).toBe(1);
  });

  it('approve fails when copy left the shelf', async () => {
    const req = await repo.submitBorrowRequest(mkBook('LIB1:CS01-1'), A.id, A.name);
    await setDoc(doc(db, 'books', 'LIB1:CS01-1'), { status: 'borrowed' }, { merge: true });
    await expect(repo.approveBorrowRequest(req.id)).rejects.toThrow(/no longer available/);
    expect(await count('loans')).toBe(0);
  });

  it('two students requesting one copy', async () => {
    const first = await repo.submitBorrowRequest(mkBook('LIB1:CS01-1'), A.id, A.name);
    await expect(repo.submitBorrowRequest(mkBook('LIB1:CS01-1'), B.id, B.name)).rejects.toThrow(
      /Another student already has a pending/
    );
    const again = await repo.submitBorrowRequest(mkBook('LIB1:CS01-1'), A.id, A.name);
    expect(again.id).toBe(first.id);
    expect(await count('activeRequests')).toBe(1);
  });

  async function borrowed() {
    const req = await repo.submitBorrowRequest(mkBook('LIB1:CS01-1'), A.id, A.name);
    return (await repo.approveBorrowRequest(req.id))!;
  }

  it('return request then confirm', async () => {
    const loan = await borrowed();
    const ret = await repo.submitReturnRequest(loan.loanId);
    expect(ret?.type).toBe('return');
    expect((await get('books', 'LIB1:CS01-1')).status).toBe('return_pending');
    expect((await get('loans', loan.loanId)).status).toBe('return_pending');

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
    const ret = await repo.submitReturnRequest(loan.loanId);
    expect(await repo.declineReturnRequest(ret!.id)).toBe(true);
    expect((await get('loans', loan.loanId)).status).toBe('active');
    expect((await get('books', 'LIB1:CS01-1')).status).toBe('borrowed');
    expect((await get('activeRequests', ret!.id)).status).toBe('rejected');
  });

  it('decline borrow sets request rejected, book untouched', async () => {
    const req = await repo.submitBorrowRequest(mkBook('LIB1:CS01-1'), A.id, A.name);
    expect(await repo.declineBorrowRequest(req.id)).toBe(true);
    expect((await get('activeRequests', req.id)).status).toBe('rejected');
    expect((await get('books', 'LIB1:CS01-1')).status).toBe('on_shelf');
  });
});
