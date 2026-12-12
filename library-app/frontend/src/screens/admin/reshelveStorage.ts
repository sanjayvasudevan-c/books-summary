import AsyncStorage from '@react-native-async-storage/async-storage';
import { parseLibraryDate } from '../../utils/dateUtils';

export const RESHELVE_STORAGE_KEY = 'admin_reshelve_queue_v2';

export interface ReshelveItem {
  id: string;
  bookId: string;
  bookTitle: string;
  shelfId: string;
  row: number;
  returnedDate: string; // YYYY-MM-DD
  reshelved: boolean;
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
