import { useEffect, useState } from 'react';
import { Hub, loadHub } from '../../services/hubRepository';

/** The published hub pack (null while loading). A missing pack is an empty hub. */
export function useHub(): Hub | null {
  const [hub, setHub] = useState<Hub | null>(null);
  useEffect(() => {
    let on = true;
    loadHub().then((h) => on && setHub(h));
    return () => {
      on = false;
    };
  }, []);
  return hub;
}
