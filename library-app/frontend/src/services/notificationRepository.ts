import { collection, doc, getDocs, limit, orderBy, query, updateDoc, where } from 'firebase/firestore';
import { auth, db } from '../config/firebase';

export interface AppNotification {
  id: string;
  type: string;
  title: string;
  body: string;
  loanId?: string | null;
  createdAt: string;
  readAt: string | null;
}

const PAGE = 30;

function requireUid(): string {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in again.');
  return uid;
}

export const unreadCount = (items: AppNotification[]) => items.filter((n) => !n.readAt).length;

/** One query of the student's latest 30 notices (newest first); no live listener. */
export async function listMyNotifications(): Promise<AppNotification[]> {
  const snap = await getDocs(
    query(collection(db, 'notifications'), where('uid', '==', requireUid()), orderBy('createdAt', 'desc'), limit(PAGE))
  );
  return snap.docs.map((d) => {
    const v = d.data() as Record<string, any>;
    return {
      id: d.id,
      type: String(v.type ?? ''),
      title: String(v.title ?? ''),
      body: String(v.body ?? ''),
      loanId: v.loanId ?? null,
      createdAt: String(v.createdAt ?? ''),
      readAt: v.readAt ? String(v.readAt) : null
    };
  });
}

export async function markNotificationRead(id: string, now: Date = new Date()): Promise<void> {
  await updateDoc(doc(db, 'notifications', id), { readAt: now.toISOString() });
}
