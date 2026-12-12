import { useCallback, useEffect, useRef, useState } from 'react';
import { LibraryApiService } from '../services/api';
import { Book } from '../types';
import { useCatalog } from './useCatalog';

export interface ShelfBooks {
  books: Book[];
  hasMore: boolean;
  loading: boolean;
  /** Number of copies the catalog assigns to this shelf (undefined until the catalog is loaded). */
  total?: number;
  loadMore(): void;
}

const MAX_SEARCH_TITLES = 10;

/**
 * Copies on one shelf, 50 per page. A search term is resolved through the catalog pack to at most
 * 10 titles of this shelf, whose copies are then paged; the whole shelf is never loaded.
 */
export function useShelfBooks(shelfId: string | null | undefined, search: string): ShelfBooks {
  const { catalog } = useCatalog();
  const [books, setBooks] = useState<Book[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const run = useRef(0);
  const term = search.trim();

  const titleIds = useCallback((): string[] | null => {
    if (!term || !catalog || !shelfId) return null;
    return catalog
      .search(term, { limit: 200 })
      .filter((t) => t.section === shelfId)
      .slice(0, MAX_SEARCH_TITLES)
      .map((t) => t.id);
  }, [term, catalog, shelfId]);

  const fetchPage = useCallback(
    async (after: number | null, reset: boolean) => {
      if (!shelfId) return;
      const id = ++run.current;
      const ids = titleIds();
      if (ids && ids.length === 0) {
        setBooks([]);
        setNext(null);
        return;
      }
      setLoading(true);
      try {
        const page = await LibraryApiService.getBooksPage(
          ids ? { titleIds: ids, limit: 50, after } : { shelfId, limit: 50, after }
        );
        if (id !== run.current) return;
        const items = ids ? page.items.filter((b) => b.shelfId === shelfId) : page.items;
        setBooks((prev) => (reset ? items : [...prev, ...items]));
        setNext(page.next);
      } finally {
        if (id === run.current) setLoading(false);
      }
    },
    [shelfId, titleIds]
  );

  useEffect(() => {
    setBooks([]);
    setNext(null);
    if (shelfId && (!term || catalog)) fetchPage(null, true);
    const unsub = LibraryApiService.subscribeToBookChanges(() => shelfId && fetchPage(null, true));
    return unsub;
  }, [shelfId, term, catalog, fetchPage]);

  const total = catalog && shelfId ? catalog.titles.filter((t) => t.section === shelfId).reduce((n, t) => n + t.copies, 0) : undefined;
  return { books, hasMore: next !== null, loading, total, loadMore: () => next !== null && fetchPage(next, false) };
}
