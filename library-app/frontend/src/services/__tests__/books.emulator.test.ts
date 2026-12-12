import { FirestoreBookRepository } from '../firestoreAdapter';
import { Book } from '../../types';
import { adminGet, adminSet, clearFirestore, createUser, signInAs } from '../../../tests/support/emulatorAuth';

const repo = new FirestoreBookRepository();

const copy = (acc: number, over: Partial<Book> = {}) =>
  ({
    id: `LIB1:ACC-${acc}`, accNo: acc, titleId: `T${acc % 3}`, title: `Title ${acc}`, author: 'A', category: 'Computer Science',
    department: acc % 2 ? 'CSE' : 'ECE', shelfId: acc <= 70 ? 'SH-CS-1' : 'SH-EC-1', row: 1, status: 'on_shelf', resourceType: 'issuable', ...over
  }) as unknown as Book;
const put = (b: Book) => adminSet('books', b.id, b as unknown as Record<string, unknown>);

beforeAll(async () => {
  await createUser('admin@college.edu', { role: 'admin' });
  await createUser('alice@college.edu');
});
beforeEach(async () => {
  await clearFirestore();
  for (let i = 1; i <= 120; i++) await put(copy(i));
  await put({ id: 'LIB1:CS01-1', title: 'Old demo', author: 'x', category: 'CS', shelfId: 'SH-CS-1', row: 1, status: 'on_shelf' } as Book);
});

describe('getBooksPage', () => {
  it('pages a shelf in accNo order with a cursor, 50 at a time', async () => {
    await signInAs('alice@college.edu');
    const p1 = await repo.getBooksPage({ shelfId: 'SH-CS-1', limit: 50 });
    expect(p1.items).toHaveLength(50);
    expect(p1.items[0].accNo).toBe(1);
    expect(p1.next).toBe(50);
    const p2 = await repo.getBooksPage({ shelfId: 'SH-CS-1', limit: 50, after: p1.next });
    expect(p2.items.map((b) => b.accNo)).toEqual(Array.from({ length: 20 }, (_, i) => 51 + i));
    expect(p2.next).toBeNull();
  });

  it('an exactly-full last page has no phantom next page', async () => {
    await signInAs('alice@college.edu');
    const p = await repo.getBooksPage({ accFrom: 1, accTo: 50, limit: 50 });
    expect(p.items).toHaveLength(50);
    expect(p.next).toBeNull();
  });

  it('clamps the limit to 50', async () => {
    await signInAs('alice@college.edu');
    expect((await repo.getBooksPage({ limit: 500 })).items).toHaveLength(50);
    expect((await repo.getBooksPage({ limit: 0 })).items).toHaveLength(1);
  });

  it('filters by titleIds, department and accession range', async () => {
    await signInAs('alice@college.edu');
    const t = await repo.getBooksPage({ titleIds: ['T1'], limit: 50 });
    expect(t.items.length).toBe(40);
    expect(t.items.every((b) => b.titleId === 'T1')).toBe(true);
    expect((await repo.getBooksPage({ titleIds: [] })).items).toEqual([]);
    const d = await repo.getBooksPage({ department: 'ECE', limit: 5 });
    expect(d.items.every((b) => b.department === 'ECE')).toBe(true);
    const r = await repo.getBooksPage({ accFrom: 10, accTo: 12 });
    expect(r.items.map((b) => b.accNo)).toEqual([10, 11, 12]);
  });
});

describe('getBooksByIds / getBookById', () => {
  it('returns known ids only, across more than 30 ids', async () => {
    await signInAs('alice@college.edu');
    const ids = [...Array.from({ length: 40 }, (_, i) => `LIB1:ACC-${i + 1}`), 'LIB1:ACC-99999'];
    const got = await repo.getBooksByIds(ids);
    expect(got).toHaveLength(40);
  });

  it('scan parsing: bare number, ACC- prefix and legacy id', async () => {
    await signInAs('alice@college.edu');
    expect((await repo.getBookById('19'))?.id).toBe('LIB1:ACC-19');
    expect((await repo.getBookById(' acc-19 '))?.id).toBe('LIB1:ACC-19');
    expect((await repo.getBookById('{"id":"LIB1:ACC-20"}'))?.id).toBe('LIB1:ACC-20');
    expect((await repo.getBookById('lib1:cs01-1'))?.id).toBe('LIB1:CS01-1'.replace('CS01', 'CS01'));
  });

  it('unknown or malformed ids give null without throwing', async () => {
    await signInAs('alice@college.edu');
    expect(await repo.getBookById('LIB1:ACC-99999')).toBeNull();
    expect(await repo.getBookById('hello')).toBeNull();
    expect(await repo.getBookById('')).toBeNull();
  });
});

describe('custody visibility and counts', () => {
  beforeEach(async () => {
    await put(copy(5, { status: 'borrowed' }));
    await adminSet('bookCustody', 'LIB1:ACC-5', {
      uid: 'someone', currentOwner: { studentId: 'S1', studentName: 'Sam', borrowedDate: '2026-12-01', dueDate: 'Dec 15, 2026', loanId: 'L1' }, history: []
    });
  });
  it('admin pages include the borrower for off-shelf copies', async () => {
    await signInAs('admin@college.edu');
    const p = await repo.getBooksPage({ accFrom: 4, accTo: 6 });
    expect(p.items.find((b) => b.accNo === 5)?.currentOwner?.studentName).toBe('Sam');
    expect(p.items.find((b) => b.accNo === 4)?.currentOwner ?? null).toBeNull();
  });
  it('student pages never include the borrower', async () => {
    await signInAs('alice@college.edu');
    const p = await repo.getBooksPage({ accFrom: 4, accTo: 6 });
    expect(p.items.find((b) => b.accNo === 5)?.currentOwner).toBeUndefined();
  });
  it('getBookCounts uses aggregate counts', async () => {
    await signInAs('admin@college.edu');
    expect(await repo.getBookCounts()).toEqual({ borrowed: 1, returnPending: 0 });
  });
});

describe('addBook', () => {
  it('assigns the next accession number from meta/accession and advances it', async () => {
    await adminSet('meta', 'accession', { next: 121 });
    await signInAs('admin@college.edu');
    const b = await repo.addBook({ title: 'New', author: 'N', category: 'Computer Science', shelfId: 'SH-CS-1', row: 2 });
    expect(b.id).toBe('LIB1:ACC-121');
    expect(b.accNo).toBe(121);
    expect((await adminGet('meta', 'accession')).next).toBe(122);
    expect((await adminGet('books', 'LIB1:ACC-121')).resourceType).toBe('issuable');
  });
  it('without a counter it continues after the highest accession', async () => {
    await signInAs('admin@college.edu');
    expect((await repo.addBook({ title: 'N', author: 'N', category: 'c', shelfId: 'SH-CS-1', row: 1 })).id).toBe('LIB1:ACC-121');
  });
});
