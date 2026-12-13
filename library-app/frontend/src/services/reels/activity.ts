import { dateKey, SessionsToday, weekKey } from './quiet';

export const SAVED_CAP = 200;
export const LEARNED_CAP = 200;
export const SEEN_CAP = 100;

/** users/{uid}/private/activity. Only ids and counters, never text typed by the student. */
export interface ReelActivity {
  week: string;
  reelsLearned: number;
  booksOpened: number;
  reelsSaved: string[];
  learnedIds: string[];
  seenIds: string[];
  sessionsToday?: SessionsToday;
}

export const emptyActivity = (now: Date): ReelActivity => ({
  week: weekKey(now), reelsLearned: 0, booksOpened: 0, reelsSaved: [], learnedIds: [], seenIds: []
});

/** Counters are per ISO week: a doc of an older week starts again at zero (saved and seen lists stay). */
export function rollWeek(a: ReelActivity | undefined, now: Date): ReelActivity {
  const base = { ...emptyActivity(now), ...(a ?? {}) };
  return base.week === weekKey(now) ? base : { ...base, week: weekKey(now), reelsLearned: 0, booksOpened: 0, learnedIds: [] };
}

const capTail = <T>(list: T[], n: number) => (list.length > n ? list.slice(list.length - n) : list);

export function startSession(a: ReelActivity | undefined, now: Date): ReelActivity {
  const r = rollWeek(a, now);
  const today = dateKey(now);
  const n = r.sessionsToday && r.sessionsToday.date === today ? r.sessionsToday.n : 0;
  return { ...r, sessionsToday: { date: today, n: n + 1 } };
}

export function markSeen(a: ReelActivity | undefined, ids: string[], now: Date): ReelActivity {
  const r = rollWeek(a, now);
  return { ...r, seenIds: capTail([...r.seenIds.filter((x) => !ids.includes(x)), ...ids], SEEN_CAP) };
}

/** "Learned" counts once per card and week: tapping it again changes nothing, so it cannot be farmed. */
export function learned(a: ReelActivity | undefined, id: string, now: Date): { next: ReelActivity; counted: boolean } {
  const r = rollWeek(a, now);
  if (r.learnedIds.includes(id)) return { next: r, counted: false };
  return { next: { ...r, reelsLearned: r.reelsLearned + 1, learnedIds: capTail([...r.learnedIds, id], LEARNED_CAP) }, counted: true };
}

export function toggleSaved(a: ReelActivity | undefined, id: string, now: Date): ReelActivity {
  const r = rollWeek(a, now);
  const has = r.reelsSaved.includes(id);
  return { ...r, reelsSaved: has ? r.reelsSaved.filter((x) => x !== id) : capTail([...r.reelsSaved, id], SAVED_CAP) };
}

/** "Open book" counts once per card and week through the same id list, kept apart from learned. */
export function openedBook(a: ReelActivity | undefined, now: Date): ReelActivity {
  const r = rollWeek(a, now);
  return { ...r, booksOpened: r.booksOpened + 1 };
}
