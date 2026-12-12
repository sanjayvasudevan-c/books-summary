import { useEffect, useMemo, useState } from 'react';
import { CatalogTitle } from '../services/catalogRepository';
import { buildSearchEngine } from '../services/search/engine';
import { useCatalog } from './useCatalog';

/** Debounced on-device search. The index is built once per loaded catalog. */
export function useSearch(query: string, opts: { dept?: string; availableOnly?: boolean } = {}) {
  const { catalog, loading, error } = useCatalog();
  const engine = useMemo(() => (catalog ? buildSearchEngine(catalog) : null), [catalog]);
  const [results, setResults] = useState<CatalogTitle[]>([]);
  useEffect(() => {
    if (!engine) return;
    const id = setTimeout(() => setResults(engine.search(query, opts)), 120);
    return () => clearTimeout(id);
  }, [engine, query, opts.dept, opts.availableOnly]);
  return { results, catalog, loading, error };
}
