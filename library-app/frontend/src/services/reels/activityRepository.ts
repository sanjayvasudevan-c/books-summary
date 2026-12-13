import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from '../../config/firebase';
import { emptyActivity, ReelActivity, rollWeek } from './activity';

function ref() {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in again.');
  return doc(db, 'users', uid, 'private', 'activity');
}

/** One Firestore read. A missing doc is an empty activity. */
export async function readActivity(now: Date = new Date()): Promise<ReelActivity> {
  const snap = await getDoc(ref());
  return snap.exists() ? rollWeek(snap.data() as ReelActivity, now) : emptyActivity(now);
}

/** Whole-document write (the student owns the doc; rules: users/{uid}/private/{d}). */
export async function writeActivity(a: ReelActivity): Promise<void> {
  await setDoc(ref(), a);
}

/** Reads, applies a pure change and writes back. One read and one write per action. */
export async function updateActivity(change: (a: ReelActivity) => ReelActivity, now: Date = new Date()): Promise<ReelActivity> {
  const next = change(await readActivity(now));
  await writeActivity(next);
  return next;
}

const prefsRef = () => {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in again.');
  return doc(db, 'users', uid, 'private', 'prefs');
};
export async function readSoundOn(): Promise<boolean> {
  const snap = await getDoc(prefsRef());
  return snap.exists() && (snap.data() as { soundOn?: boolean }).soundOn === true;
}
export async function writeSoundOn(on: boolean): Promise<void> {
  await setDoc(prefsRef(), { soundOn: on }, { merge: true });
}
