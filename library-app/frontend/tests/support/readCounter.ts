/**
 * Counts Firestore document reads (documents returned by getDoc / getDocs / onSnapshot / getCountFromServer).
 * Use with: jest.mock('firebase/firestore', () => require('<path>/readCounter').wrapFirestore(jest.requireActual('firebase/firestore')))
 */
export interface ReadStats {
  docs: number;
  calls: number;
  byCollection: Record<string, number>;
}

let stats: ReadStats = { docs: 0, calls: 0, byCollection: {} };

export function resetReads(): void {
  stats = { docs: 0, calls: 0, byCollection: {} };
}

export function readStats(): ReadStats {
  return { docs: stats.docs, calls: stats.calls, byCollection: { ...stats.byCollection } };
}

function add(path: string, n: number): void {
  stats.docs += n;
  const col = path.split('/')[0] || '?';
  stats.byCollection[col] = (stats.byCollection[col] ?? 0) + n;
}

function queryCollection(q: any): string {
  return q?._query?.path?.canonicalString?.() ?? q?.path ?? q?._query?.collectionGroup ?? '?';
}

export function wrapFirestore<T extends Record<string, any>>(actual: T): T {
  const wrapped: Record<string, any> = { ...actual };
  wrapped.getDoc = async (ref: any) => {
    const snap = await actual.getDoc(ref);
    stats.calls += 1;
    add(ref.path, 1); // a read of a missing document is billed as one read
    return snap;
  };
  wrapped.getDocs = async (q: any) => {
    const snap = await actual.getDocs(q);
    stats.calls += 1;
    for (const d of snap.docs) add(d.ref.path, 1); // an empty result is billed as 1 by Firestore; not counted here
    return snap;
  };
  wrapped.getCountFromServer = async (q: any) => {
    const snap = await actual.getCountFromServer(q);
    stats.calls += 1;
    add(queryCollection(q), 1); // an aggregation is billed as at least one read
    return snap;
  };
  wrapped.onSnapshot = (ref: any, ...rest: any[]) => {
    const first = typeof rest[0] === 'function' ? rest[0] : rest[0]?.next;
    const counted = (snap: any) => {
      stats.calls += 1;
      if (snap?.docs) for (const d of snap.docs) add(d.ref.path, 1);
      else if (snap?.ref) add(snap.ref.path, 1);
      first?.(snap);
    };
    return actual.onSnapshot(ref, counted, ...rest.slice(1));
  };
  return wrapped as T;
}
