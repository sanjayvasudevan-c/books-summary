import { useEffect, useState } from 'react';
import { LibraryApiService } from '../../services/api';
import { LendingService } from '../../services/lendingService';
import { Book, BookInput, Category, LayoutConfig, ActiveRequest } from '../../types';
import { ReshelveItem, getTodayIso, loadReshelveQueue, saveReshelveQueue } from './reshelveStorage';

/**
 * Catalog, lending queues and reshelve queue for the admin screens, plus the actions that mutate
 * them. Handler bodies are moved unchanged from AdminCatalogScreen.
 */
export function useAdminData() {
  const [books, setBooks] = useState<Book[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [layout, setLayout] = useState<LayoutConfig | null>(null);
  const [pendingBorrows, setPendingBorrows] = useState<ActiveRequest[]>([]);
  const [pendingReturns, setPendingReturns] = useState<ActiveRequest[]>([]);
  const [reshelveQueue, setReshelveQueue] = useState<ReshelveItem[]>([]);
  const [busyRequestId, setBusyRequestId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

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
    loadCatalog();

    const unsubBooks = LibraryApiService.subscribeToBookChanges(() => loadCatalog());
    const unsubLending = LendingService.subscribe(() => loadCatalog());
    return () => {
      unsubBooks();
      unsubLending();
    };
  }, []);

  const loadCatalog = async () => {
    const [bRes, cRes, lRes, pBorrows, pReturns] = await Promise.all([
      LibraryApiService.getBooksPage({ limit: 50 }).then((p) => p.items),
      LibraryApiService.getCategories(),
      LibraryApiService.getLayout(),
      LendingService.getPendingBorrowRequests(),
      LendingService.getPendingReturnRequests()
    ]);
    setBooks(bRes);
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
      await loadCatalog();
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
      await loadCatalog();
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
      await loadCatalog();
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
      await loadCatalog();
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
    await loadCatalog();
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
    await loadCatalog();
  };

  return {
    books,
    categories,
    layout,
    pendingBorrows,
    pendingReturns,
    reshelveQueue,
    busyRequestId,
    actionError,
    dismissActionError: () => setActionError(null),
    reload: loadCatalog,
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
