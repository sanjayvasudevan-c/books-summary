import { useCallback, useEffect, useRef, useState } from 'react';
import { CmsDoc, CmsStatus, cmsRepository } from '../../../services/cms/cmsRepository';
import { ContentType } from '../../../cms/types';
import { errText, useCmsSession } from './session';

export type StatusFilter = CmsStatus | 'all';

export function useCmsList(type: ContentType) {
  const { role, clubId } = useCmsSession();
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [items, setItems] = useState<CmsDoc[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);

  const fetchPage = useCallback(
    async (after: string | null, replace: boolean) => {
      const mine = ++seq.current;
      setLoading(true);
      setError(null);
      try {
        const page = await cmsRepository.listPage(type, {
          status: filter === 'all' ? undefined : filter,
          after,
          clubId: role === 'club_owner' ? clubId ?? '' : undefined
        });
        if (mine !== seq.current) return; // a newer request (filter change) won
        setItems((cur) => (replace ? page.items : [...cur, ...page.items]));
        setNext(page.next);
      } catch (e) {
        if (mine === seq.current) setError(errText(e));
      } finally {
        if (mine === seq.current) setLoading(false);
      }
    },
    [type, filter, role, clubId]
  );

  useEffect(() => {
    setItems([]);
    setNext(null);
    void fetchPage(null, true);
  }, [fetchPage]);

  return {
    filter,
    setFilter,
    items,
    loading,
    error,
    hasMore: next !== null,
    loadMore: () => (next && !loading ? fetchPage(next, false) : Promise.resolve()),
    refresh: () => fetchPage(null, true)
  };
}
