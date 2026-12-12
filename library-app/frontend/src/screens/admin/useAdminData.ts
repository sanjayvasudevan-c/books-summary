import { useEffect, useRef, useState } from 'react';
import { loadCatalog } from '../../services/catalogRepository';
import { LibraryApiService } from '../../services/api';
import { LendingService } from '../../services/lendingService';
import { Book, BookInput, Category, LayoutConfig, ActiveRequest } from '../../types';
import { ReshelveItem, getTodayIso, loadReshelveQueue, saveReshelveQueue } from './reshelveStorage';

/**
 * Catalog, lending queues and reshelve queue for the admin screens, plus the actions that mutate
 * them. Handler bodies are moved unchanged from AdminCatalogScreen.
 */
export function useAdminData() {
  // Working set only: the copies named by pending requests and the reshelve queue (never the whole catalog).
  const [books, setBooks] = useState<Book[]>([]);
  const [bookTotal, setBookTotal] = useState<number | undefined>(undefined);
  const [borrowedCount, setBorrowedCount] = useState<number | undefined>(undefined);
  const [categories, setCategories] = useState<Category[]>([]);
  const [layout, setLayout] = useState<LayoutConfig | null>(null);
  const [pendingBorrows, setPendingBorrows] = useState<ActiveRequest[]>([]);
  const [pendingReturns, setPendingReturns] = useState<ActiveRequest[]>([]);
  const [reshelveQueue, setReshelveQueue] = useState<ReshelveItem[]>([]);
  const [busyRequestId, setBusyRequestId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const queueRef = useRef<ReshelveItem[]>([]);
  queueRef.current = reshelveQueue;

  useEffect(() => {
    loadReshelveQueue().then((queue) => {
      if (queue.length > 0) setReshelveQueue(queue);
    });
  }, []);

  const persistReshelveQueue = (next: ReshelveItem[]) => {
    setReshelveQueue(next);
    saveReshelveQueue(next);
  };

  useEffect(() => {
    loadCatalogData();

    const unsubBooks = LibraryApiService.subscribeToBookChanges(() => loadCatalogData());
    const unsubLending = LendingService.subscribe(() => loadCatalogData());
    return () => {
      unsubBooks();
      unsubLending();
    };
  }, []);

  const loadCatalogData = async () => {
    const [cRes, lRes, pBorrows, pReturns, counts, catalog] = await Promise.all([
      LibraryApiService.getCategories(),
      LibraryApiService.getLayout(),
      LendingService.getPendingBorrowRequests(),
      LendingService.getPendingReturnRequests(),
      LibraryApiService.getBookCounts(),
      loadCatalog().catch(() => null)
    ]);
    const ids = [...pBorrows, ...pReturns].map((r) => r.bookId).concat(queueRef.current.map((i) => i.bookId));
    const working = ids.length ? await LibraryApiService.getBooksByIds(ids) : [];
    setBooks(working);
    setBookTotal(catalog?.copyTotal);
    setBorrowedCount(counts.borrowed + counts.returnPending);
    setCategories(cRes);
    setLayout(lRes);
    setPendingBorrows(pBorrows);
    setPendingReturns(pReturns);
  };

  const approveBorrow = async (requestId: string) => {
    setActionError(null);
    setBusyRequestId(requestId);
    try {
      await LendingService.approveBorrowRequest(requestId);
      await loadCatalogData();
    } catch (err: any) {
      setActionError(err?.message || 'Failed to approve borrow request.');
    } finally {
      setBusyRequestId(null);
    }
  };

  const declineBorrow = async (requestId: string) => {
    setActionError(null);
    setBusyRequestId(requestId);
    try {
      await LendingService.declineBorrowRequest(requestId);
      await loadCatalogData();
    } finally {
      setBusyRequestId(null);
    }
  };

  const confirmReturn = async (req: ActiveRequest) => {
    setActionError(null);
    setBusyRequestId(req.id);
    try {
      const ok = await LendingService.confirmReturnRequest(req.id);
      if (ok) {
        const matchedBook = books.find((b) => b.id === req.bookId);
        const item: ReshelveItem = {
          id: `RESHELVE-${req.id}-${Date.now()}`,
          bookId: req.bookId,
          bookTitle: req.bookTitle,
          shelfId: matchedBook?.shelfId || req.shelfId,
          row: matchedBook?.row || 1,
          returnedDate: getTodayIso(),
          reshelved: false
        };
        persistReshelveQueue([item, ...reshelveQueue]);
      }
      await loadCatalogData();
    } catch (err: any) {
      setActionError(err?.message || 'Failed to confirm return.');
    } finally {
      setBusyRequestId(null);
    }
  };

  const declineReturn = async (requestId: string) => {
    setActionError(null);
    setBusyRequestId(requestId);
    try {
      await LendingService.declineReturnRequest(requestId);
      await loadCatalogData();
    } finally {
      setBusyRequestId(null);
    }
  };

  const markReshelved = (reshelveId: string) => {
    const next = reshelveQueue.map((item) =>
      item.id === reshelveId ? { ...item, reshelved: true } : item
    );
    persistReshelveQueue(next);
  };

  /** Creates the book only; callers decide when to reload (matches the original save flow). */
  const addBook = (input: BookInput): Promise<Book> => LibraryApiService.addBook(input);

  const deleteBook = async (id: string) => {
    await LibraryApiService.deleteBook(id);
    await loadCatalogData();
  };

  const moveBookRow = async (book: Book, newRow: number) => {
    if (book.row === newRow) return;
    await LibraryApiService.updateBook(book.id, {
      title: book.title,
      author: book.author,
      category: book.category,
      shelfId: book.shelfId,
      row: newRow,
      description: book.description
    });
    await loadCatalogData();
  };

  return {
    books,
    bookTotal,
    borrowedCount,
    categories,
    layout,
    pendingBorrows,
    pendingReturns,
    reshelveQueue,
    busyRequestId,
    actionError,
    dismissActionError: () => setActionError(null),
    reload: loadCatalogData,
    approveBorrow,
    declineBorrow,
    confirmReturn,
    declineReturn,
    markReshelved,
    addBook,
    deleteBook,
    moveBookRow
  };
}
