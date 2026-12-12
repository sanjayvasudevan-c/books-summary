import { doc, getDoc, setDoc } from 'firebase/firestore';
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
export interface LeaderboardEntry { uid: string; name: string; dept: string; count: number; xp: number }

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
