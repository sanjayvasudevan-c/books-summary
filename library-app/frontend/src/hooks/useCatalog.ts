import { useCallback, useEffect, useState } from 'react';
import { CatalogIndex, loadCatalog } from '../services/catalogRepository';

export function useCatalog() {
  const [catalog, setCatalog] = useState<CatalogIndex | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback((fresh = false) => {
    setLoading(true);
    loadCatalog({ fresh })
      .then((c) => {
        setCatalog(c);
        setError(null);
      })
      .catch((e) => setError(e instanceof Error ? e : new Error(String(e))))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => load(), [load]);
  return { catalog, loading, error, reload: () => load(true) };
}
