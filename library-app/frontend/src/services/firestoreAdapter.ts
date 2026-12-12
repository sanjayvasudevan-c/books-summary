import {
  collection,
  doc,
  documentId,
  getCountFromServer,
  orderBy,
  limit,
  startAfter,
  QueryConstraint,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  runTransaction,
  writeBatch,
  deleteField,
  Transaction,
  DocumentSnapshot
} from 'firebase/firestore';
import { auth, db } from '../config/firebase';
import { newId } from '../utils/ids';
import {
  Book,
  BookInput,
  BookHistoryEntry,
  BookOwner,
  BookReview,
  Category,
  LayoutConfig,
  ActiveRequest,
  StudentLoan,
  IBookRepository,
  ILendingRepository,
  BookPageQuery,
  Page
} from '../types';
import { copyIdFromAccNo, parseCopyId } from '../utils/bookId';
import { AuthService } from './authService';
import { invalidateAvailability } from './availabilityRepository';

import mockLayout from '../../assets/data/layout.json';
import mockCategories from '../../assets/data/categories.json';

const BOOKS_COL = 'books';
const REQUESTS_COL = 'activeRequests';
const LOANS_COL = 'loans';
const LOCKS_COL = 'borrowLocks';

function requireUid(): string {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in again.');
  return uid;
}

const CUSTODY_COL = 'bookCustody';
const AVAIL_COL = 'availability';
const REFERENCE_ERROR = 'Reference copies cannot be borrowed.';

/** Availability tracking applies to issuable copies that know their title and department doc. */
function availKey(book: Pick<Book, 'titleId' | 'availDept' | 'resourceType'>): { dept: string; titleId: string } | null {
  return book.titleId && book.availDept && book.resourceType !== 'reference'
    ? { dept: book.availDept, titleId: book.titleId }
    : null;
}

/**
 * Writes the new on-shelf count for a title (and its back-on date when none is left) inside a transaction.
 * The availability snapshot must have been read before any write of the transaction.
 */
function writeAvailability(
  tx: Transaction,
  key: { dept: string; titleId: string },
  snap: DocumentSnapshot,
  delta: 1 | -1,
  dueIso?: string
): void {
  const ref = doc(db, AVAIL_COL, key.dept);
  const data = snap.exists() ? (snap.data() as { counts?: Record<string, number>; backOn?: Record<string, string> }) : {};
  const next = Math.max(0, (data.counts?.[key.titleId] ?? 0) + delta);
  const earlier = data.backOn?.[key.titleId];
  const back = next === 0 && dueIso ? (earlier && earlier < dueIso ? earlier : dueIso) : null;
  if (snap.exists()) {
    tx.update(ref, {
      [`counts.${key.titleId}`]: next,
      [`backOn.${key.titleId}`]: back ?? deleteField()
    });
  } else {
    tx.set(ref, { counts: { [key.titleId]: next }, backOn: back ? { [key.titleId]: back } : {} });
  }
}

/** bookCustody/{copyId}: who holds the copy and its loan history. Admin-read (plus the borrower). */
interface CustodyDoc {
  uid: string | null;
  currentOwner: BookOwner | null;
  history: BookHistoryEntry[];
}

async function isAdminSession(): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) return false;
  try {
    return (await user.getIdTokenResult()).claims.role === 'admin';
  } catch {
    return false;
  }
}

// Borrower identity never lives on the (student-readable) books doc; legacy copies are scrubbed on touch.
const SCRUB_LEGACY = { currentOwner: deleteField(), history: deleteField() };

function withCustody(book: Book, custody?: CustodyDoc): Book {
  return {
    ...book,
    currentOwner: custody ? custody.currentOwner : book.currentOwner ?? null,
    history: custody ? custody.history : book.history || []
  };
}

const bookChangeListeners = new Set<() => void>();
export function notifyBooksChanged(): void {
  bookChangeListeners.forEach((l) => {
    try {
      l();
    } catch (e) {
      console.warn('book change listener failed', e);
    }
  });
}

const PAGE_MAX = 50;
const IN_MAX = 30;

function chunk<T>(list: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += n) out.push(list.slice(i, i + n));
  return out;
}

/** Student view of a copy never carries borrower fields, even from legacy docs. */
function toStudentBook(id: string, raw: Book): Book {
  const { currentOwner, history, ...rest } = raw;
  return { ...rest, id } as Book;
}

/** Admin custody for the given copies: one `in` read per 30 non-shelved copies (never the collection). */
async function custodyFor(ids: string[]): Promise<Map<string, CustodyDoc>> {
  const out = new Map<string, CustodyDoc>();
  for (const part of chunk(ids, IN_MAX)) {
    const snap = await getDocs(query(collection(db, CUSTODY_COL), where(documentId(), 'in', part)));
    snap.docs.forEach((d) => out.set(d.id, d.data() as CustodyDoc));
  }
  return out;
}

async function withAdminCustody(books: Book[]): Promise<Book[]> {
  if (!(await isAdminSession())) return books.map((b) => toStudentBook(b.id, b));
  const off = books.filter((b) => b.status !== 'on_shelf').map((b) => b.id);
  const custody = off.length ? await custodyFor(off) : new Map<string, CustodyDoc>();
  return books.map((b) => withCustody({ ...b, currentOwner: undefined, history: undefined } as Book, custody.get(b.id)));
}

/**
 * Cloud Firestore implementation of IBookRepository. Never reads the whole `books` collection:
 * single-doc reads for scans, `limit <= 50` pages ordered by accNo, and `in` lookups of <= 30 ids.
 */
export class FirestoreBookRepository implements IBookRepository {
  subscribeToBookChanges(listener: () => void): () => void {
    bookChangeListeners.add(listener);
    return () => {
      bookChangeListeners.delete(listener);
    };
  }

  async getBooksPage(q: BookPageQuery): Promise<Page<Book>> {
    const size = Math.min(Math.max(Math.floor(q.limit ?? PAGE_MAX), 1), PAGE_MAX);
    const cons: QueryConstraint[] = [];
    if (q.shelfId) cons.push(where('shelfId', '==', q.shelfId));
    if (q.department) cons.push(where('department', '==', q.department));
    if (q.titleIds) {
      const ids = q.titleIds.slice(0, IN_MAX);
      if (ids.length === 0) return { items: [], next: null };
      cons.push(where('titleId', 'in', ids));
    }
    if (q.accFrom != null) cons.push(where('accNo', '>=', q.accFrom));
    if (q.accTo != null) cons.push(where('accNo', '<=', q.accTo));
    cons.push(orderBy('accNo'));
    if (q.after != null) cons.push(startAfter(q.after));
    cons.push(limit(size + 1));
    const snap = await getDocs(query(collection(db, BOOKS_COL), ...cons));
    const all = snap.docs.map((d) => ({ ...(d.data() as Book), id: d.id }));
    const hasMore = all.length > size;
    const items = await withAdminCustody(all.slice(0, size));
    return { items, next: hasMore ? items[items.length - 1].accNo ?? null : null };
  }

  async getBooksByIds(ids: string[]): Promise<Book[]> {
    const unique = [...new Set(ids)];
    const found = new Map<string, Book>();
    for (const part of chunk(unique, IN_MAX)) {
      const snap = await getDocs(query(collection(db, BOOKS_COL), where(documentId(), 'in', part)));
      snap.docs.forEach((d) => found.set(d.id, { ...(d.data() as Book), id: d.id }));
    }
    const ordered = unique.map((id) => found.get(id)).filter((b): b is Book => !!b);
    return withAdminCustody(ordered);
  }

  async getBookCounts(): Promise<{ borrowed: number; returnPending: number }> {
    const [b, r] = await Promise.all([
      getCountFromServer(query(collection(db, BOOKS_COL), where('status', '==', 'borrowed'))),
      getCountFromServer(query(collection(db, BOOKS_COL), where('status', '==', 'return_pending')))
    ]);
    return { borrowed: b.data().count, returnPending: r.data().count };
  }

  async getLayout(): Promise<LayoutConfig> {
    return mockLayout as LayoutConfig;
  }

  async getCategories(): Promise<Category[]> {
    return mockCategories as Category[];
  }

  async getBookById(id: string): Promise<Book | null> {
    const parsed = parseCopyId(id);
    if (!parsed) return null;
    const snap = await getDoc(doc(db, BOOKS_COL, parsed.copyId));
    if (!snap.exists()) return null;
    const [book] = await withAdminCustody([{ ...(snap.data() as Book), id: snap.id }]);
    return book;
  }

  async addBook(input: BookInput): Promise<Book> {
    // New copies get the next accession number from meta/accession (set by the import).
    const counterRef = doc(db, 'meta', 'accession');
    const book = await runTransaction(db, async (tx) => {
      const snap = await tx.get(counterRef);
      let accNo: number;
      if (snap.exists()) {
        accNo = (snap.data() as { next: number }).next;
      } else {
        const top = await getDocs(query(collection(db, BOOKS_COL), orderBy('accNo', 'desc'), limit(1)));
        accNo = top.empty ? 1 : ((top.docs[0].data() as Book).accNo ?? 0) + 1;
      }
      const copy: Book = {
        id: copyIdFromAccNo(accNo),
        accNo,
        title: input.title,
        author: input.author,
        category: input.category,
        shelfId: input.shelfId,
        row: input.row,
        status: 'on_shelf',
        resourceType: 'issuable',
        loc: null,
        description: input.description || ''
      };
      tx.set(doc(db, BOOKS_COL, copy.id), copy);
      tx.set(counterRef, { next: accNo + 1 });
      return copy;
    });
    notifyBooksChanged();
    return book;
  }

  async updateBook(id: string, input: BookInput): Promise<Book> {
    const ref = doc(db, BOOKS_COL, id);
    await updateDoc(ref, {
      title: input.title,
      author: input.author,
      category: input.category,
      shelfId: input.shelfId,
      row: input.row,
      description: input.description || ''
    });
    const updated = await getDoc(ref);
    if (!updated.exists()) throw new Error('Book not found');
    notifyBooksChanged();
    return { ...(updated.data() as Book), id: updated.id };
  }

  async updateBookStatus(
    id: string,
    status: Book['status'],
    unavailableUntil?: string,
    currentOwner?: Book['currentOwner'],
    historyEntry?: BookHistoryEntry
  ): Promise<Book> {
    const ref = doc(db, BOOKS_COL, id);
    const custodyRef = doc(db, CUSTODY_COL, id);
    const updatedBook = await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('Book not found');
      const custodySnap = await tx.get(custodyRef);

      const current = snap.data() as Book;
      const prior = custodySnap.exists() ? (custodySnap.data() as CustodyDoc) : undefined;
      const history = [...(prior?.history || current.history || [])];

      if (historyEntry) {
        const idx = history.findIndex((h) => h.loanId === historyEntry.loanId);
        if (idx >= 0) {
          history[idx] = { ...history[idx], ...historyEntry };
        } else {
          history.unshift(historyEntry);
        }
      }
      const owner = currentOwner !== undefined ? currentOwner : prior ? prior.currentOwner : current.currentOwner ?? null;

      tx.update(ref, { status, unavailableUntil: unavailableUntil ?? deleteField(), ...SCRUB_LEGACY });
      const next: CustodyDoc = { uid: prior?.uid ?? null, currentOwner: owner, history };
      tx.set(custodyRef, next);
      return { ...current, id: snap.id, status, unavailableUntil, currentOwner: owner, history } as Book;
    });

    notifyBooksChanged();
    return updatedBook;
  }

  async addOrUpdateBookReview(
    bookId: string,
    review: {
      studentId: string;
      studentName: string;
      rating: number;
      comment: string;
    }
  ): Promise<Book> {
    const ref = doc(db, BOOKS_COL, bookId);
    const updatedBook = await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('Book not found');

      const current = snap.data() as Book;
      const existingRatings: BookReview[] = Array.isArray(current.ratings)
        ? [...current.ratings]
        : [];

      const entry: BookReview = {
        id: `REV-${review.studentId}-${Date.now()}`,
        studentId: review.studentId,
        studentName: review.studentName,
        rating: Math.min(5, Math.max(1, Math.round(review.rating))),
        comment: review.comment.trim(),
        createdAt: new Date().toISOString(),
        moderationStatus: 'pending'
      };

      const existingIdx = existingRatings.findIndex(
        (r) => r.studentId === review.studentId
      );
      if (existingIdx >= 0) {
        existingRatings[existingIdx] = entry;
      } else {
        existingRatings.unshift(entry);
      }

      const ratingsCount = existingRatings.length;
      const averageRating =
        ratingsCount > 0
          ? Number(
              (
                existingRatings.reduce((sum, r) => sum + r.rating, 0) / ratingsCount
              ).toFixed(1)
            )
          : 0;

      tx.update(ref, {
        ratings: existingRatings,
        averageRating,
        ratingsCount
      });

      return {
        ...current,
        id: snap.id,
        ratings: existingRatings,
        averageRating,
        ratingsCount
      } as Book;
    });

    return updatedBook;
  }

  async deleteBook(id: string): Promise<void> {
    await deleteDoc(doc(db, BOOKS_COL, id));
    notifyBooksChanged();
  }
}

/**
 * Cloud Firestore implementation of ILendingRepository with real-time onSnapshot
 * sync and atomic Firestore transactions across books, activeRequests, and loans.
 */
export class FirestoreLendingRepository implements ILendingRepository {
  private resolveStudentIdentity(studentId?: string, studentName?: string) {
    const current = AuthService.getCurrentUser();
    return {
      studentId: studentId || current?.studentId || 'STU-9921',
      studentName:
        studentName ||
        (current ? `${current.name} (${current.department})` : 'Student')
    };
  }

  subscribe(listener: () => void): () => void {
    const unsubReqs = onSnapshot(
      collection(db, REQUESTS_COL),
      () => listener(),
      (err) => console.warn('Firestore activeRequests listener error:', err)
    );
    const unsubLoans = onSnapshot(
      collection(db, LOANS_COL),
      () => listener(),
      (err) => console.warn('Firestore loans listener error:', err)
    );
    return () => {
      unsubReqs();
      unsubLoans();
    };
  }

  async submitBorrowRequest(
    book: Book,
    studentId?: string,
    studentName?: string
  ): Promise<ActiveRequest> {
    const identity = this.resolveStudentIdentity(studentId, studentName);
    const studentUid = requireUid();
    const bookRef = doc(db, BOOKS_COL, book.id);
    const lockRef = doc(db, LOCKS_COL, book.id);

    // One transaction: the borrowLocks/{copy} doc is the atomic "someone already asked" guard
    // (students cannot read each other's requests, and rules forbid overwriting a lock).
    return runTransaction(db, async (tx) => {
      const bookSnap = await tx.get(bookRef);
      if (!bookSnap.exists()) {
        throw new Error('Book copy no longer exists in catalog.');
      }
      const liveBook = bookSnap.data() as Book;
      if (liveBook.resourceType === 'reference') throw new Error(REFERENCE_ERROR);
      if (liveBook.status !== 'on_shelf') {
        throw new Error('This copy is currently checked out or awaiting return verification.');
      }

      const lockSnap = await tx.get(lockRef);
      if (lockSnap.exists()) {
        const lock = lockSnap.data() as { requestId: string; studentUid: string };
        if (lock.studentUid !== studentUid) {
          throw new Error('Another student already has a pending borrow request for this copy.');
        }
        const existing = await tx.get(doc(db, REQUESTS_COL, lock.requestId));
        if (existing.exists() && (existing.data() as ActiveRequest).status === 'pending') {
          return existing.data() as ActiveRequest;
        }
        throw new Error('This copy has a stale request lock; ask the librarian to clear it.');
      }

      let reqId = newId('REQ');
      let reqRef = doc(db, REQUESTS_COL, reqId);
      for (let i = 0; i < 3 && (await tx.get(reqRef)).exists(); i++) {
        reqId = newId('REQ');
        reqRef = doc(db, REQUESTS_COL, reqId);
      }
      const today = new Date().toISOString().split('T')[0];
      const newReq: ActiveRequest = {
        id: reqId,
        type: 'borrow',
        bookId: book.id,
        bookTitle: liveBook.title,
        bookAuthor: liveBook.author,
        category: liveBook.category,
        shelfId: liveBook.shelfId,
        studentId: identity.studentId,
        studentUid,
        studentName: identity.studentName,
        requestDate: today,
        status: 'pending'
      };
      tx.set(reqRef, newReq);
      tx.set(lockRef, { requestId: reqId, studentUid, createdAt: today });
      return newReq;
    });
  }

  async approveBorrowRequest(requestId: string): Promise<StudentLoan | null> {
    const reqRef = doc(db, REQUESTS_COL, requestId);
    let touchedDept: string | null = null;

    const loan = await runTransaction(db, async (tx) => {
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) return null;

      const req = reqSnap.data() as ActiveRequest;
      if (req.status !== 'pending' || req.type !== 'borrow') return null;

      const bookRef = doc(db, BOOKS_COL, req.bookId);
      const bookSnap = await tx.get(bookRef);
      if (!bookSnap.exists()) {
        throw new Error('Cannot approve: copy no longer exists.');
      }

      const bookData = bookSnap.data() as Book;
      if (bookData.resourceType === 'reference') throw new Error(REFERENCE_ERROR);
      if (bookData.status !== 'on_shelf') {
        throw new Error('Cannot approve: copy is no longer available on the shelf.');
      }
      const avail = availKey(bookData);
      const availSnap = avail ? await tx.get(doc(db, AVAIL_COL, avail.dept)) : null;

      const issueDate = new Date();
      const dueDate = new Date();
      dueDate.setDate(dueDate.getDate() + 14);
      const formattedDueDate = dueDate.toLocaleDateString('en-US', {
        month: 'short',
        day: '2-digit',
        year: 'numeric'
      });
      const issuedIso = issueDate.toISOString().split('T')[0];
      let loanId = newId('LOAN');
      for (let i = 0; i < 3 && (await tx.get(doc(db, LOANS_COL, loanId))).exists(); i++) {
        loanId = newId('LOAN');
      }

      const owner: BookOwner = {
        studentId: req.studentId,
        studentName: req.studentName,
        borrowedDate: issuedIso,
        dueDate: formattedDueDate,
        loanId
      };

      const historyEntry: BookHistoryEntry = {
        loanId,
        studentId: req.studentId,
        studentName: req.studentName,
        borrowedDate: issuedIso,
        dueDate: formattedDueDate
      };

      const custodyRef = doc(db, CUSTODY_COL, req.bookId);
      const priorSnap = await tx.get(custodyRef);
      const priorHistory = priorSnap.exists()
        ? (priorSnap.data() as CustodyDoc).history
        : bookData.history || [];
      const custody: CustodyDoc = {
        uid: req.studentUid ?? null,
        currentOwner: owner,
        history: [historyEntry, ...priorHistory]
      };

      tx.update(bookRef, {
        status: 'borrowed',
        unavailableUntil: formattedDueDate,
        ...SCRUB_LEGACY
      });
      tx.set(custodyRef, custody);

      tx.update(reqRef, {
        status: 'approved',
        loanId,
        dueDate: formattedDueDate
      });

      const newLoan: StudentLoan = {
        loanId,
        requestId: req.id,
        bookId: req.bookId,
        bookTitle: req.bookTitle,
        bookAuthor: req.bookAuthor,
        category: req.category,
        shelfId: req.shelfId,
        studentId: req.studentId,
        ...(req.studentUid ? { studentUid: req.studentUid } : {}),
        studentName: req.studentName,
        issueDate: issuedIso,
        dueDate: formattedDueDate,
        status: 'active',
        lateFeePerDay: '$1.00'
      };

      tx.set(doc(db, LOANS_COL, loanId), newLoan);
      tx.delete(doc(db, LOCKS_COL, req.bookId));
      if (avail && availSnap) {
        writeAvailability(tx, avail, availSnap, -1, dueDate.toISOString().split('T')[0]);
        touchedDept = avail.dept;
      }
      return newLoan;
    });

    if (touchedDept) invalidateAvailability(touchedDept);
    notifyBooksChanged();
    return loan;
  }

  async declineBorrowRequest(requestId: string): Promise<boolean> {
    const reqRef = doc(db, REQUESTS_COL, requestId);
    return runTransaction(db, async (tx) => {
      const snap = await tx.get(reqRef);
      if (!snap.exists()) return false;
      const req = snap.data() as ActiveRequest;
      // Only a pending borrow request can be declined; never flip an approved one.
      if (req.status !== 'pending' || req.type !== 'borrow') return false;
      tx.update(reqRef, { status: 'rejected' });
      tx.delete(doc(db, LOCKS_COL, req.bookId));
      return true;
    });
  }

  async submitReturnRequest(loanId: string): Promise<ActiveRequest | null> {
    const studentUid = requireUid();
    const loanRef = doc(db, LOANS_COL, loanId);
    const today = new Date().toISOString().split('T')[0];

    const createdReq = await runTransaction(db, async (tx) => {
      const loanSnap = await tx.get(loanRef);
      if (!loanSnap.exists()) return null;

      const loan = loanSnap.data() as StudentLoan;
      if (loan.status !== 'active') return null;

      let reqId = newId('REQ');
      let reqRef = doc(db, REQUESTS_COL, reqId);
      for (let i = 0; i < 3 && (await tx.get(reqRef)).exists(); i++) {
        reqId = newId('REQ');
        reqRef = doc(db, REQUESTS_COL, reqId);
      }

      const bookRef = doc(db, BOOKS_COL, loan.bookId);
      tx.update(bookRef, { status: 'return_pending' });
      tx.update(loanRef, { status: 'return_pending' });

      const returnReq: ActiveRequest = {
        id: reqId,
        type: 'return',
        bookId: loan.bookId,
        bookTitle: loan.bookTitle,
        bookAuthor: loan.bookAuthor,
        category: loan.category,
        shelfId: loan.shelfId,
        studentId: loan.studentId,
        studentUid,
        studentName: loan.studentName,
        requestDate: today,
        status: 'pending',
        loanId: loan.loanId,
        dueDate: loan.dueDate
      };

      tx.set(reqRef, returnReq);
      return returnReq;
    });

    return createdReq;
  }

  async confirmReturnRequest(requestId: string, adminName?: string): Promise<boolean> {
    const reqRef = doc(db, REQUESTS_COL, requestId);
    const approver = adminName || AuthService.getCurrentUser()?.name || 'Circulation Desk';
    const today = new Date().toISOString().split('T')[0];
    let touchedDept: string | null = null;

    const result = await runTransaction(db, async (tx) => {
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) return false;

      const req = reqSnap.data() as ActiveRequest;
      if (req.status !== 'pending' || req.type !== 'return') return false;

      const bookRef = doc(db, BOOKS_COL, req.bookId);
      const bookSnap = await tx.get(bookRef);
      const avail = bookSnap.exists() ? availKey(bookSnap.data() as Book) : null;
      const availSnap = avail ? await tx.get(doc(db, AVAIL_COL, avail.dept)) : null;

      const loanRef = req.loanId ? doc(db, LOANS_COL, req.loanId) : null;
      const loanSnap = loanRef ? await tx.get(loanRef) : null;
      const loanData = loanSnap?.exists() ? (loanSnap.data() as StudentLoan) : null;
      const custodyRef = doc(db, CUSTODY_COL, req.bookId);
      const custodySnap = await tx.get(custodyRef);

      if (bookSnap.exists()) {
        const bookData = bookSnap.data() as Book;
        const history = [
          ...(custodySnap.exists() ? (custodySnap.data() as CustodyDoc).history : bookData.history || [])
        ];
        const histIdx = history.findIndex((h) => h.loanId === req.loanId);
        const closedEntry: BookHistoryEntry = {
          loanId: req.loanId || '',
          studentId: req.studentId,
          studentName: req.studentName,
          borrowedDate: loanData?.issueDate || today,
          dueDate: req.dueDate || '',
          returnedDate: today,
          returnApprovedBy: approver
        };

        if (histIdx >= 0) {
          history[histIdx] = { ...history[histIdx], ...closedEntry };
        } else {
          history.unshift(closedEntry);
        }

        tx.update(bookRef, {
          status: 'on_shelf',
          unavailableUntil: deleteField(),
          ...SCRUB_LEGACY
        });
        const released: CustodyDoc = { uid: null, currentOwner: null, history };
        tx.set(custodyRef, released);
      }

      if (loanRef && loanSnap?.exists()) {
        tx.update(loanRef, {
          status: 'returned',
          returnedDate: today,
          returnApprovedBy: approver
        });
      }

      tx.update(reqRef, { status: 'approved' });
      if (avail && availSnap) {
        writeAvailability(tx, avail, availSnap, 1);
        touchedDept = avail.dept;
      }
      return true;
    });

    if (touchedDept) invalidateAvailability(touchedDept);
    notifyBooksChanged();
    return result;
  }

  async declineReturnRequest(requestId: string): Promise<boolean> {
    const reqRef = doc(db, REQUESTS_COL, requestId);

    const result = await runTransaction(db, async (tx) => {
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) return false;

      const req = reqSnap.data() as ActiveRequest;
      const loanRef = req.loanId ? doc(db, LOANS_COL, req.loanId) : null;
      const loanSnap = loanRef ? await tx.get(loanRef) : null;

      if (loanRef && loanSnap?.exists()) {
        const loan = loanSnap.data() as StudentLoan;
        tx.update(loanRef, { status: 'active' });
        tx.update(doc(db, BOOKS_COL, loan.bookId), { status: 'borrowed' });
      }

      tx.update(reqRef, { status: 'rejected' });
      return true;
    });

    return result;
  }

  async getUserActiveLoans(_studentId?: string): Promise<StudentLoan[]> {
    // The optional studentId is ignored: students may only query their own uid (rules are not filters).
    const uid = requireUid();
    const snap = await getDocs(
      query(collection(db, LOANS_COL), where('studentUid', '==', uid), where('status', '==', 'active'))
    );
    return snap.docs.map((d) => d.data() as StudentLoan);
  }

  async getUserPendingReturns(_studentId?: string): Promise<StudentLoan[]> {
    // The optional studentId is ignored: students may only query their own uid (rules are not filters).
    const uid = requireUid();
    const snap = await getDocs(
      query(
        collection(db, LOANS_COL),
        where('studentUid', '==', uid),
        where('status', '==', 'return_pending')
      )
    );
    return snap.docs.map((d) => d.data() as StudentLoan);
  }

  async getUserBorrowingHistory(_studentId?: string): Promise<StudentLoan[]> {
    // The optional studentId is ignored: students may only query their own uid (rules are not filters).
    const uid = requireUid();
    const snap = await getDocs(
      query(
        collection(db, LOANS_COL),
        where('studentUid', '==', uid),
        where('status', '==', 'returned')
      )
    );
    return snap.docs.map((d) => d.data() as StudentLoan);
  }

  async getUserPendingBorrowRequests(_studentId?: string): Promise<ActiveRequest[]> {
    // The optional studentId is ignored: students may only query their own uid (rules are not filters).
    const uid = requireUid();
    const snap = await getDocs(
      query(
        collection(db, REQUESTS_COL),
        where('studentUid', '==', uid),
        where('type', '==', 'borrow'),
        where('status', '==', 'pending')
      )
    );
    return snap.docs.map((d) => d.data() as ActiveRequest);
  }

  async getRequestForBook(bookId: string): Promise<ActiveRequest | null> {
    // Students can only see their own requests; admins see every pending request for the copy.
    const uid = requireUid();
    const isAdmin = (await auth.currentUser!.getIdTokenResult()).claims.role === 'admin';
    const snap = await getDocs(
      query(
        collection(db, REQUESTS_COL),
        where('bookId', '==', bookId),
        where('status', '==', 'pending'),
        ...(isAdmin ? [] : [where('studentUid', '==', uid)])
      )
    );
    const items = snap.docs.map((d) => d.data() as ActiveRequest);
    return items.find((r) => r.studentUid === uid) || items[0] || null;
  }

  async getPendingBorrowRequests(): Promise<ActiveRequest[]> {
    const snap = await getDocs(
      query(
        collection(db, REQUESTS_COL),
        where('type', '==', 'borrow'),
        where('status', '==', 'pending')
      )
    );
    return snap.docs.map((d) => d.data() as ActiveRequest);
  }

  async getPendingReturnRequests(): Promise<ActiveRequest[]> {
    const snap = await getDocs(
      query(
        collection(db, REQUESTS_COL),
        where('type', '==', 'return'),
        where('status', '==', 'pending')
      )
    );
    return snap.docs.map((d) => d.data() as ActiveRequest);
  }

  async getAllActiveRequests(): Promise<ActiveRequest[]> {
    const snap = await getDocs(collection(db, REQUESTS_COL));
    return snap.docs.map((d) => d.data() as ActiveRequest);
  }
}
