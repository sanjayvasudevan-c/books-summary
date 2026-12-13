import { RulesTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, setDoc } from 'firebase/firestore';
import { UID, Who, db, makeEnv } from './helpers';

// Lane V7: reel activity and sound preference (users/{uid}/private/*) and the ambient registry (config/ambient).
let env: RulesTestEnvironment;
beforeAll(async () => {
  env = await makeEnv();
});
afterAll(async () => {
  await env.cleanup();
});
beforeEach(async () => {
  await env.clearFirestore();
});
const get = (who: Who, p: string) => getDoc(doc(db(env, who), p));
const set = (who: Who, p: string, data: object) => setDoc(doc(db(env, who), p), data);

const ACTIVITY = { week: '2026-W50', reelsLearned: 1, booksOpened: 0, reelsSaved: ['a'], learnedIds: ['a'], seenIds: ['a'], sessionsToday: { date: '2026-12-12', n: 1 } };

describe('users/{uid}/private/activity', () => {
  it('owner reads and writes', async () => {
    await assertSucceeds(set('alice', `users/${UID.alice}/private/activity`, ACTIVITY));
    await assertSucceeds(get('alice', `users/${UID.alice}/private/activity`));
    await assertSucceeds(set('alice', `users/${UID.alice}/private/activity`, { ...ACTIVITY, reelsLearned: 2 }));
  });
  it('another student, an editor and an admin cannot read or write it', async () => {
    await set('alice', `users/${UID.alice}/private/activity`, ACTIVITY);
    for (const who of ['bob', 'editor', 'admin'] as Who[]) {
      await assertFails(get(who, `users/${UID.alice}/private/activity`));
      await assertFails(set(who, `users/${UID.alice}/private/activity`, { ...ACTIVITY, reelsLearned: 99 }));
    }
  });
  it('anonymous and bad identities are denied', async () => {
    for (const who of ['anon', 'unverifiedAdmin', 'offdomainAdmin'] as Who[]) {
      await assertFails(get(who, `users/${UID.alice}/private/activity`));
    }
  });
  it('the owner can delete their own activity', async () => {
    await set('alice', `users/${UID.alice}/private/activity`, ACTIVITY);
    await assertSucceeds(deleteDoc(doc(db(env, 'alice'), `users/${UID.alice}/private/activity`)));
  });
});

describe('users/{uid}/private/prefs (soundOn)', () => {
  it('owner only', async () => {
    await assertSucceeds(set('alice', `users/${UID.alice}/private/prefs`, { soundOn: true }));
    await assertFails(set('bob', `users/${UID.alice}/private/prefs`, { soundOn: false }));
    await assertFails(get('bob', `users/${UID.alice}/private/prefs`));
  });
});

describe('config/ambient (the registered ambient loops)', () => {
  const REG = { tracks: [{ id: 'soft-pad', label: 'Soft pad', path: 'ambient/soft-pad.m4a' }] };
  it('students read, only the admin writes', async () => {
    await assertSucceeds(set('admin', 'config/ambient', REG));
    await assertSucceeds(get('alice', 'config/ambient'));
    for (const who of ['alice', 'editor', 'clubOwner', 'anon'] as Who[]) await assertFails(set(who, 'config/ambient', REG));
    await assertFails(get('anon', 'config/ambient'));
  });
});

describe('reels collection (CMS drafts and published cards are never student-readable)', () => {
  const CARD = { id: 'r1', type: 'hook', headline: 'h', topics: ['linux'], status: 'draft', version: 1, isMock: true };
  it('editor and admin write, students and club owners cannot read or write', async () => {
    await assertSucceeds(set('editor', 'reels/r1', CARD));
    await assertSucceeds(get('admin', 'reels/r1'));
    for (const who of ['alice', 'bob', 'clubOwner', 'anon'] as Who[]) {
      await assertFails(get(who, 'reels/r1'));
      await assertFails(set(who, 'reels/r2', { ...CARD, id: 'r2' }));
    }
  });
  it('activity of one student stays invisible to the editor', async () => {
    await set('alice', `users/${UID.alice}/private/activity`, ACTIVITY);
    await assertFails(get('editor', `users/${UID.alice}/private/activity`));
  });
});
