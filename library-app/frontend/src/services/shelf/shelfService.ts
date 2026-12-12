import { collection, doc, documentId, getDoc, getDocs, limit, orderBy, query, runTransaction, updateDoc, where } from 'firebase/firestore';
import { db } from '../../config/firebase';
import { Book, Slot } from '../../types';
import { CatalogIndex, loadCatalog } from '../catalogRepository';
import { resolveManualSlot, suggest } from './allocator';
import { callKey, callNumber, compareCall, normalizeCallNo } from './callNo';
import { confirmPlacement, PlacementResult } from './shelfRepository';
import { AllocCtx, AllocInput, Neighbour, ReshelveTask, ShelfGeom, ShelfRules, Suggestion, TitleMemory } from './types';

export interface ServiceDeps {
  catalog?: CatalogIndex;
  now?: string;
}

export function neighboursFrom(index: CatalogIndex, callNoClean: string | null | undefined, n = 5, selfTitleId?: string) {
  const { clean } = normalizeCallNo(callNoClean);
  const target = callNumber(callKey(clean) ? clean : null);
  if (!clean || target === null) return [];
  return index.titles
    .filter((t) => t.id !== selfTitleId && t.callNo && callNumber(t.callNo) !== null)
    .map((t) => ({ t, d: Math.abs(callNumber(t.callNo)! - target) }))
    .sort((a, b) => a.d - b.d || compareCall(a.t.callNo!, b.t.callNo!) || (a.t.id < b.t.id ? -1 : 1))
    .slice(0, n)
    .map(({ t }) => ({ titleId: t.id, callNoClean: t.callNo!, title: t.title }));
}

type CopyLike = Pick<Book, 'titleId' | 'callNo' | 'department'>;

export async function loadAllocatorContext(book: CopyLike, deps: ServiceDeps = {}): Promise<AllocCtx> {
  const shelfSnap = await getDocs(collection(db, 'shelves'));
  const shelves: Record<string, ShelfGeom> = {};
  shelfSnap.docs.forEach((d) => (shelves[d.id] = { ...(d.data() as Omit<ShelfGeom, 'shelfId'>), shelfId: d.id }));
  const [rulesSnap, titleSnap, modelSnap] = await Promise.all([
    getDoc(doc(db, 'config', 'shelfRules')),
    book.titleId ? getDoc(doc(db, 'titles', book.titleId)) : Promise.resolve(null),
    getDoc(doc(db, 'shelfModel', 'dept'))
  ]);
  if (!rulesSnap.exists()) throw new Error('Shelf rules are not set up yet (run seed_placement.py)');
  const titleMemory = (titleSnap?.exists() ? (titleSnap.data() as { locMemory?: TitleMemory }).locMemory : null) ?? null;
  const deptModel = modelSnap.exists() ? ((modelSnap.data() as { counts?: AllocCtx['deptModel'] }).counts ?? {}) : {};

  let neighbours: Neighbour[] = [];
  const { clean } = normalizeCallNo(book.callNo);
  if (clean && callKey(clean)) {
    const index = deps.catalog ?? (await loadCatalog());
    const near = neighboursFrom(index, clean, 5, book.titleId);
    if (near.length) {
      const snap = await getDocs(query(collection(db, 'titles'), where(documentId(), 'in', near.map((x) => x.titleId))));
      const homes = new Map<string, Slot>();
      snap.docs.forEach((d) => {
        const home = (d.data() as { locMemory?: TitleMemory }).locMemory?.home;
        if (home) homes.set(d.id, home);
      });
      neighbours = near.filter((x) => homes.has(x.titleId)).map((x) => ({ callNoClean: x.callNoClean, title: x.title, slot: homes.get(x.titleId)! }));
    }
  }
  return { rules: rulesSnap.data() as ShelfRules, shelves, titleMemory, neighbours, deptModel };
}

export async function suggestForCopy(book: Book, deps: ServiceDeps = {}): Promise<Suggestion> {
  const ctx = await loadAllocatorContext(book, deps);
  const loc = book.loc && book.loc.shelfId ? book.loc : null;
  const input: AllocInput = {
    copyId: book.id,
    titleId: book.titleId,
    callNoClean: normalizeCallNo(book.callNo).clean,
    primaryDept: book.department,
    resourceType: book.resourceType ?? 'issuable',
    currentLoc: loc
  };
  return suggest(input, ctx);
}

export async function suggestForNewBook(
  input: { category: string; hintShelfId?: string; title?: string; titleId?: string; callNo?: string },
  deps: ServiceDeps = {}
): Promise<Suggestion> {
  const ctx = await loadAllocatorContext({ titleId: input.titleId, callNo: input.callNo, department: undefined }, deps);
  return suggest(
    { copyId: 'NEW', titleId: input.titleId, callNoClean: normalizeCallNo(input.callNo).clean, hintShelfId: input.hintShelfId, resourceType: 'issuable' },
    ctx
  );
}

export async function createReshelveTask(book: Book, requestId: string, deps: ServiceDeps = {}): Promise<ReshelveTask> {
  const id = `RT-${requestId}`;
  const ref = doc(db, 'reshelveTasks', id);
  const existing = await getDoc(ref);
  if (existing.exists()) return { ...(existing.data() as Omit<ReshelveTask, 'id'>), id };
  const suggestion = await suggestForCopy(book, deps);
  const task: Omit<ReshelveTask, 'id'> = strip({
    copyId: book.id,
    titleId: book.titleId,
    title: book.title,
    status: 'pending',
    suggestion,
    createdAt: deps.now ?? new Date().toISOString()
  }) as Omit<ReshelveTask, 'id'>;
  return runTransaction(db, async (tx) => {
    const again = await tx.get(ref);
    if (again.exists()) return { ...(again.data() as Omit<ReshelveTask, 'id'>), id };
    tx.set(ref, task);
    return { ...task, id };
  });
}

function strip<T extends Record<string, unknown>>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}

export async function listPendingTasks(): Promise<ReshelveTask[]> {
  const snap = await getDocs(query(collection(db, 'reshelveTasks'), where('status', '==', 'pending'), orderBy('createdAt'), limit(50)));
  return snap.docs.map((d) => ({ ...(d.data() as Omit<ReshelveTask, 'id'>), id: d.id }));
}

export function confirmTask(task: ReshelveTask, slot?: Slot, note?: string): Promise<PlacementResult> {
  return confirmPlacement({
    copyId: task.copyId,
    slot: slot ?? task.suggestion.best.slot,
    reason: 'reshelve',
    suggestion: task.suggestion,
    taskId: task.id,
    overrideNote: note
  });
}

export async function refreshTaskSuggestion(task: ReshelveTask, deps: ServiceDeps = {}): Promise<ReshelveTask> {
  const snap = await getDoc(doc(db, 'books', task.copyId));
  if (!snap.exists()) throw new Error('Book not found');
  const suggestion = await suggestForCopy({ ...(snap.data() as Book), id: snap.id }, deps);
  await updateDoc(doc(db, 'reshelveTasks', task.id), { suggestion });
  return { ...task, suggestion };
}

/** First free bay in the chosen shelf/row (hint bay first); null when the row is full or the shelf is unknown. */
export async function resolveSlotForAdd(shelfId: string, row: number, bayHint?: number): Promise<Slot | null> {
  const snap = await getDoc(doc(db, 'shelves', shelfId));
  if (!snap.exists()) return null;
  const shelves = { [shelfId]: { ...(snap.data() as Omit<ShelfGeom, 'shelfId'>), shelfId } };
  return resolveManualSlot(shelves, shelfId, row, bayHint);
}
