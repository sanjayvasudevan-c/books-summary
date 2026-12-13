import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db } from '../config/firebase';

export interface UserStats {
  xp: number;
  level: number;
  weekStreak: number;
  badges: { id: string; name: string }[];
  totalReturned: number;
  monthReturned: number;
  topCategories: string[];
  recap: { week: string; books: number; xp: number };
}
export interface LeaderboardEntry { name: string; dept: string; count: number; xp: number }

function requireUid(): string {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in again.');
  return uid;
}

export const monthPeriod = (d: Date = new Date()) => `month-${d.toISOString().slice(0, 7)}`;

/** XP needed to reach the next level (level n+1 starts at 100 * n^1.5). */
export const xpForNextLevel = (level: number) => Math.ceil(100 * Math.pow(level, 1.5));

export async function getMyStats(): Promise<UserStats | null> {
  const snap = await getDoc(doc(db, 'userStats', requireUid()));
  return snap.exists() ? (snap.data() as UserStats) : null;
}

export async function getLeaderboard(period = monthPeriod()): Promise<LeaderboardEntry[]> {
  const snap = await getDoc(doc(db, 'leaderboards', period));
  return snap.exists() ? ((snap.data() as { entries?: LeaderboardEntry[] }).entries ?? []) : [];
}

export async function getLeaderboardOptIn(): Promise<boolean> {
  const snap = await getDoc(doc(db, 'users', requireUid(), 'private', 'prefs'));
  return snap.exists() && (snap.data() as { leaderboardOptIn?: boolean }).leaderboardOptIn === true;
}

export async function setLeaderboardOptIn(on: boolean): Promise<void> {
  await setDoc(doc(db, 'users', requireUid(), 'private', 'prefs'), { leaderboardOptIn: on }, { merge: true });
}

export interface NotificationPrefs { push: boolean; email: boolean }

/** Both channels are on until the student turns one off (matches the server, which treats a missing key as on). */
export async function getNotificationPrefs(): Promise<NotificationPrefs> {
  const snap = await getDoc(doc(db, 'users', requireUid()));
  const p = (snap.exists() ? (snap.data() as { notificationPrefs?: Partial<NotificationPrefs> }).notificationPrefs : undefined) ?? {};
  return { push: p.push !== false, email: p.email !== false };
}

/** Writes only `notificationPrefs` (the rules allow that key on the student's own user doc). */
export async function setNotificationPrefs(prefs: NotificationPrefs): Promise<void> {
  await updateDoc(doc(db, 'users', requireUid()), { notificationPrefs: { push: prefs.push, email: prefs.email } });
}
