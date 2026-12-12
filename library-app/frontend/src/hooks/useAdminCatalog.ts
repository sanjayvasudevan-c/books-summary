import { useCallback, useEffect, useRef, useState } from 'react';
import { LibraryApiService } from '../services/api';
import { Book } from '../types';
import { parseCopyId } from '../utils/bookId';
import { useCatalog } from './useCatalog';

export interface AdminCatalog {
  books: Book[];
  hasMore: boolean;
  loading: boolean;
  /** Total number of copies in the catalog (from the pack), shown in the search placeholder. */
  total: number;
  loadMore(): void;
}

const PAGE = 50;
const MAX_TITLES = 10;
const DEBOUNCE_MS = 250;

/**
 * Paged, searchable catalog list for the admin Catalog tab. Empty query: all copies by accession, 50 at a time.
 * Accession / copy id: one document read. Text: the pack finds up to 10 titles, their copies are paged.
 */
export function useAdminCatalog(query: string): AdminCatalog {
  const { catalog } = useCatalog();
  const [books, setBooks] = useState<Book[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const run = useRef(0);
  const first = useRef(true);
  const q = query.trim();

  const fetchPage = useCallback(
    async (after: number | null, reset: boolean) => {
      const id = ++run.current;
      setLoading(true);
      try {
        let items: Book[] = [];
        let cursor: number | null = null;
        const parsed = q ? parseCopyId(q) : null;
        if (parsed) {
          const one = await LibraryApiService.getBookById(parsed.copyId);
          items = one ? [one] : [];
        } else if (q) {
          const titleIds = (catalog?.search(q, { limit: MAX_TITLES }) ?? []).map((t) => t.id);
          if (titleIds.length) {
            const page = await LibraryApiService.getBooksPage({ titleIds, limit: PAGE, after });
            items = page.items;
            cursor = page.next;
          }
        } else {
          const page = await LibraryApiService.getBooksPage({ limit: PAGE, after });
          items = page.items;
          cursor = page.next;
        }
        if (id !== run.current) return;
        setBooks((prev) => (reset ? items : [...prev, ...items]));
        setNext(cursor);
      } finally {
        if (id === run.current) setLoading(false);
      }
    },
    [q, catalog]
  );

  useEffect(() => {
    const wait = first.current ? 0 : DEBOUNCE_MS;
    first.current = false;
    const timer = setTimeout(() => fetchPage(null, true), wait);
    return () => clearTimeout(timer);
  }, [fetchPage]);

  useEffect(() => LibraryApiService.subscribeToBookChanges(() => fetchPage(null, true)), [fetchPage]);

  return {
    books,
    hasMore: next !== null,
    loading,
    total: catalog?.copyTotal ?? books.length,
    loadMore: () => next !== null && fetchPage(next, false)
  };
}
