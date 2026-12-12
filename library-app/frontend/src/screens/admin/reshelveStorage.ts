import AsyncStorage from '@react-native-async-storage/async-storage';
import { parseLibraryDate } from '../../utils/dateUtils';
import { ReshelveTask, Suggestion } from '../../services/shelf/types';

export const RESHELVE_STORAGE_KEY = 'admin_reshelve_queue_v2';

export interface ReshelveItem {
  id: string;
  bookId: string;
  bookTitle: string;
  shelfId: string;
  row: number;
  returnedDate: string; // YYYY-MM-DD
  reshelved: boolean;
  /** Stored reshelve task this item mirrors (Firestore `reshelveTasks/{taskId}`). */
  taskId?: string;
  bay?: number;
  /** The allocator's suggestion (reason + alternatives) shown on the guided card. */
  suggestion?: Suggestion;
  /** Set when no suggestion could be made (offline, rules not seeded, no space). */
  suggestionError?: string;
}

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function toIsoDay(dateStr?: string): string {
  const d = parseLibraryDate(dateStr);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Returns the persisted queue, or [] when missing, unparseable or not an array. */
export async function loadReshelveQueue(): Promise<ReshelveItem[]> {
  try {
    const raw = await AsyncStorage.getItem(RESHELVE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** Persists the queue; storage errors are swallowed (as before). */
export async function saveReshelveQueue(items: ReshelveItem[]): Promise<void> {
  try {
    await AsyncStorage.setItem(RESHELVE_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
}

export function itemFromTask(task: ReshelveTask, base: Partial<ReshelveItem> = {}): ReshelveItem {
  const slot = task.suggestion.best.slot;
  return {
    id: task.id,
    taskId: task.id,
    bookId: task.copyId,
    bookTitle: task.title,
    shelfId: slot.shelfId,
    row: slot.row,
    bay: slot.bay,
    returnedDate: (task.createdAt || '').slice(0, 10) || getTodayIso(),
    reshelved: task.status !== 'pending',
    suggestion: task.suggestion,
    ...base
  };
}

/** Local (AsyncStorage) queue merged with the pending tasks stored in Firestore. */
export function mergeTasksIntoQueue(local: ReshelveItem[], tasks: ReshelveTask[]): ReshelveItem[] {
  const pending = new Set(tasks.map((t) => t.id));
  const known = new Set(local.map((i) => i.taskId).filter(Boolean));
  const next = local.map((i) => (i.taskId && !i.reshelved && !pending.has(i.taskId) ? { ...i, reshelved: true } : i));
  const added = tasks
    .filter((t) => !known.has(t.id))
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0))
    .map((t) => itemFromTask(t));
  return [...added, ...next];
}
