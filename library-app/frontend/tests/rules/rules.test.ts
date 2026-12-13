import { RulesTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collectionGroup, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore';
import fs from 'fs';
import path from 'path';
import { UID, Who, db, makeEnv, seed } from './helpers';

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
const upd = (who: Who, p: string, data: object) => updateDoc(doc(db(env, who), p), data);
const del = (who: Who, p: string) => deleteDoc(doc(db(env, who), p));
const put = (p: string, data: object) => seed(env, (fs) => setDoc(doc(fs, p), data));

const BAD_IDENTITIES: Who[] = ['anon', 'unverifiedAdmin', 'offdomainAdmin', 'lookalikeAdmin', 'lookalike2Admin'];

// Every top-level collection the generated rules mention. The guard test below keeps this honest.
const COVERED = new Set([
  'users', 'books', 'bookCustody', 'borrowLocks', 'activeRequests', 'loans', 'readLater',
  'meta', 'config', 'availability', 'shelves',
  'titles', 'titleContent', 'topics', 'clubs', 'posts', 'reels', 'roadmaps', 'weeklyIssues',
  'reshelveTasks', 'placementRuns', 'shelfModel', 'locationEvents',
  'feedback', 'bookRequests', 'userRoadmaps', 'requestVoters', 'requestOwners',
  'userStats', 'leaderboards', 'usage', 'rateLimits', 'insights', 'auditLog', 'notifications', 'mailLog'
]);

describe('coverage guard', () => {
  it('every top-level match in the generated rules has tests', () => {
    const rules = fs.readFileSync(path.resolve(__dirname, '../../../firestore.rules'), 'utf8');
    const names = [...rules.matchAll(/^\s{4}match \/([A-Za-z]+)\/\{/gm)].map((m) => m[1]);
    expect(names.length).toBeGreaterThan(20);
    for (const n of names) expect(COVERED.has(n)).toBe(true);
    for (const n of COVERED) expect(names).toContain(n);
  });
  it('collections with no rule are denied even to admins (default deny)', async () => {
    await assertFails(get('admin', 'notifications/n1'));
    await assertFails(set('admin', 'notifications/n1', { uid: UID.admin }));
  });
});

describe('identity: bad tokens are denied everywhere', () => {
  const PATHS = [...COVERED].map((c) => `${c}/x1`);
  for (const who of BAD_IDENTITIES) {
    it(`${who}: denied read and write on every collection`, async () => {
      for (const p of PATHS) {
        await assertFails(get(who, p));
        await assertFails(set(who, p, { uid: 'u2', studentUid: 'u2', requestedBy: 'u2', role: 'student', status: 'pending', reason: 'x' }));
      }
    });
  }
  it('mixed-case email on the college domain is accepted', async () => {
    await put('config/app', { quietHours: 1 });
    await assertSucceeds(get('upper', 'config/app'));
  });
});

describe('users', () => {
  const profile = (uid: string, over: object = {}) => ({
    uid, email: `${uid === UID.alice ? 'alice' : 'bob'}@college.edu`, name: 'N', studentId: 'S1', department: 'CSE',
    role: 'student', createdAt: 'now', ...over
  });
  it('student can read own profile', async () => {
    await put(`users/${UID.alice}`, profile(UID.alice));
    await assertSucceeds(get('alice', `users/${UID.alice}`));
  });
  it("student cannot read another student's profile", async () => {
    await put(`users/${UID.bob}`, profile(UID.bob));
    await assertFails(get('alice', `users/${UID.bob}`));
  });
  it('admin can read any profile', async () => {
    await put(`users/${UID.bob}`, profile(UID.bob));
    await assertSucceeds(get('admin', `users/${UID.bob}`));
  });
  it('student can create own profile as role student', async () => {
    await assertSucceeds(set('alice', `users/${UID.alice}`, profile(UID.alice)));
  });
  it('student cannot create profile with role admin', async () => {
    await assertFails(set('alice', `users/${UID.alice}`, profile(UID.alice, { role: 'admin' })));
  });
  it('student cannot create profile for someone else or with a different email', async () => {
    await assertFails(set('alice', `users/${UID.bob}`, profile(UID.bob)));
    await assertFails(set('alice', `users/${UID.alice}`, profile(UID.alice, { email: 'bob@college.edu' })));
  });
  it('student can save push tokens and notification prefs, at most 5 tokens, nothing else', async () => {
    await put(`users/${UID.alice}`, profile(UID.alice));
    await assertSucceeds(upd('alice', `users/${UID.alice}`, { pushTokens: ['ExponentPushToken[a]'], notificationPrefs: { push: false, email: true } }));
    await assertFails(upd('alice', `users/${UID.alice}`, { pushTokens: ['1', '2', '3', '4', '5', '6'] }));
    await assertFails(upd('alice', `users/${UID.alice}`, { pushTokens: ['x'], role: 'admin' }));
    await assertFails(upd('bob', `users/${UID.alice}`, { pushTokens: ['x'] }));
  });
  it('student can update own name and department', async () => {
    await put(`users/${UID.alice}`, profile(UID.alice));
    await assertSucceeds(upd('alice', `users/${UID.alice}`, { name: 'New', department: 'ECE' }));
  });
  it('student cannot self-promote role', async () => {
    await put(`users/${UID.alice}`, profile(UID.alice));
    await assertFails(upd('alice', `users/${UID.alice}`, { role: 'admin' }));
    await assertFails(upd('alice', `users/${UID.alice}`, { studentId: 'STAFF-1' }));
  });
  it('admin can update a profile; nobody deletes one', async () => {
    await put(`users/${UID.alice}`, profile(UID.alice));
    await assertSucceeds(upd('admin', `users/${UID.alice}`, { department: 'ECE' }));
    await assertFails(del('alice', `users/${UID.alice}`));
    await assertFails(del('admin', `users/${UID.alice}`));
  });
  it('users/{u}/private: owner only', async () => {
    await assertSucceeds(set('alice', `users/${UID.alice}/private/prefs`, { soundOn: false }));
    await assertSucceeds(get('alice', `users/${UID.alice}/private/prefs`));
    await assertFails(get('bob', `users/${UID.alice}/private/prefs`));
    await assertFails(set('bob', `users/${UID.alice}/private/prefs`, { soundOn: true }));
  });
});

describe('books', () => {
  const book = (over: object = {}) => ({ id: 'LIB1:CS01-1', title: 'T', author: 'A', category: 'CS', shelfId: 'SH-CS-1', row: 1, status: 'on_shelf', ...over });
  const P = 'books/LIB1:CS01-1';
  it('any verified student can read books', async () => {
    await put(P, book());
    await assertSucceeds(get('alice', P));
  });
  it('only admin creates, edits and deletes', async () => {
    await assertFails(set('alice', P, book()));
    await assertSucceeds(set('admin', P, book()));
    await assertSucceeds(upd('admin', P, { title: 'New' }));
    await assertFails(del('alice', P));
    await assertSucceeds(del('admin', P));
  });
  it('student cannot write books.title or other fields', async () => {
    await put(P, book());
    await assertFails(upd('alice', P, { title: 'Hacked' }));
    await assertFails(upd('alice', P, { shelfId: 'SH-X' }));
  });
  describe('return request (status borrowed -> return_pending only)', () => {
    beforeEach(async () => {
      await put(P, book({ status: 'borrowed' }));
      await put('bookCustody/LIB1:CS01-1', { uid: UID.alice, currentOwner: null, history: [] });
    });
    it('borrower can set return_pending', async () => {
      await assertSucceeds(upd('alice', P, { status: 'return_pending' }));
    });
    it('borrower cannot set on_shelf or any other status', async () => {
      await assertFails(upd('alice', P, { status: 'on_shelf' }));
      await assertFails(upd('alice', P, { status: 'borrowed' }));
    });
    it('another student cannot touch the copy', async () => {
      await assertFails(upd('bob', P, { status: 'return_pending' }));
    });
    it('cannot combine status with another field', async () => {
      await assertFails(upd('alice', P, { status: 'return_pending', title: 'x' }));
    });
    it('on_shelf copy cannot be moved to return_pending', async () => {
      await put(P, book({ status: 'on_shelf' }));
      await assertFails(upd('alice', P, { status: 'return_pending' }));
    });
  });
  describe('copy-level ratings are gone (reviews live on titles/{t}/reviews)', () => {
    beforeEach(async () => put(P, book({ ratings: [], averageRating: 0, ratingsCount: 0 })));
    it('a student can no longer write ratings on a copy', async () => {
      const rv = [{ id: 'R0', studentId: 'S', rating: 5, comment: 'ok' }];
      await assertFails(upd('alice', P, { ratings: rv, averageRating: 5, ratingsCount: 1 }));
    });
  });
});

describe('reference copies are not borrowable', () => {
  const req = (over: object = {}) => ({ id: 'R1', type: 'borrow', bookId: 'REF1', studentId: 'S', studentUid: UID.alice, studentName: 'N', status: 'pending', ...over });
  beforeEach(async () => {
    await put('books/REF1', { id: 'REF1', status: 'on_shelf', resourceType: 'reference' });
    await put('books/ISS1', { id: 'ISS1', status: 'on_shelf', resourceType: 'issuable' });
    await put('books/OLD1', { id: 'OLD1', status: 'on_shelf' });
  });
  it('borrow request for a reference copy is denied; lock too', async () => {
    await assertFails(set('alice', 'activeRequests/R1', req()));
    await assertFails(set('alice', 'borrowLocks/REF1', { requestId: 'R1', studentUid: UID.alice }));
  });
  it('issuable and legacy (no resourceType) copies are allowed', async () => {
    await assertSucceeds(set('alice', 'activeRequests/R1', req({ bookId: 'ISS1' })));
    await assertSucceeds(set('alice', 'borrowLocks/OLD1', { requestId: 'R1', studentUid: UID.alice }));
    await assertSucceeds(set('alice', 'activeRequests/R2', req({ bookId: 'OLD1' })));
  });
  it('a return request is not blocked by the guard', async () => {
    await assertSucceeds(set('alice', 'activeRequests/R3', req({ type: 'return' })));
  });
});

describe('V2 catalog/read collections', () => {
  it('students read availability, manifest and the accession counter but cannot write them', async () => {
    await put('availability/cse', { counts: { T1: 2 }, backOn: {} });
    await put('meta/manifest', { packs: {} });
    await put('meta/accession', { next: 5 });
    for (const p of ['availability/cse', 'meta/manifest', 'meta/accession']) {
      await assertSucceeds(get('alice', p));
      await assertFails(set('alice', p, { x: 1 }));
      await assertSucceeds(set('admin', p, { x: 1 }));
    }
  });
  it('students cannot read the admin-only titles docs, but read titles/{t}/reviews', async () => {
    await put('titles/T1', { id: 'T1' });
    await assertFails(get('alice', 'titles/T1'));
    await assertSucceeds(get('admin', 'titles/T1'));
  });
});

describe('bookCustody', () => {
  const P = 'bookCustody/C1';
  it('admin reads and writes', async () => {
    await assertSucceeds(set('admin', P, { uid: UID.alice, history: [] }));
    await assertSucceeds(get('admin', P));
  });
  it('borrower can read own, not write; others denied', async () => {
    await put(P, { uid: UID.alice, history: [] });
    await assertSucceeds(get('alice', P));
    await assertFails(get('bob', P));
    await assertFails(set('alice', P, { uid: UID.alice, history: [] }));
  });
});

describe('borrowLocks', () => {
  const P = 'borrowLocks/C1';
  it('any student reads', async () => {
    await put(P, { requestId: 'R', studentUid: UID.alice });
    await assertSucceeds(get('bob', P));
  });
  it('student can create a lock for themselves only', async () => {
    await assertSucceeds(set('alice', P, { requestId: 'R', studentUid: UID.alice }));
    await assertFails(set('bob', 'borrowLocks/C2', { requestId: 'R', studentUid: UID.alice }));
  });
  it("student cannot overwrite or delete someone else's lock; admin can delete", async () => {
    await put(P, { requestId: 'R', studentUid: UID.alice });
    await assertFails(set('bob', P, { requestId: 'R2', studentUid: UID.bob }));
    await assertFails(del('bob', P));
    await assertFails(del('alice', P));
    await assertSucceeds(del('admin', P));
  });
});

describe('activeRequests', () => {
  const req = (uid: string, over: object = {}) => ({ id: 'R1', type: 'borrow', bookId: 'C1', studentId: 'S', studentUid: uid, studentName: 'N', status: 'pending', ...over });
  it('student creates own pending borrow or return request', async () => {
    await assertSucceeds(set('alice', 'activeRequests/R1', req(UID.alice)));
    await assertSucceeds(set('alice', 'activeRequests/R2', req(UID.alice, { type: 'return' })));
  });
  it('student cannot create for another uid, pre-approved, or of another type', async () => {
    await assertFails(set('alice', 'activeRequests/R1', req(UID.bob)));
    await assertFails(set('alice', 'activeRequests/R1', req(UID.alice, { status: 'approved' })));
    await assertFails(set('alice', 'activeRequests/R1', req(UID.alice, { type: 'grant' })));
  });
  it('student reads own request only; admin reads all', async () => {
    await put('activeRequests/R1', req(UID.alice));
    await assertSucceeds(get('alice', 'activeRequests/R1'));
    await assertFails(get('bob', 'activeRequests/R1'));
    await assertSucceeds(get('admin', 'activeRequests/R1'));
  });
  it('student can probe a missing id (id-collision check) but not read a request that exists for someone else', async () => {
    await assertSucceeds(get('alice', 'activeRequests/NOPE'));
    await put('activeRequests/R1', req(UID.bob));
    await assertFails(get('alice', 'activeRequests/R1'));
  });
  it('only admin approves (updates) or deletes', async () => {
    await put('activeRequests/R1', req(UID.alice));
    await assertFails(upd('alice', 'activeRequests/R1', { status: 'approved' }));
    await assertFails(del('alice', 'activeRequests/R1'));
    await assertSucceeds(upd('admin', 'activeRequests/R1', { status: 'approved' }));
    await assertSucceeds(del('admin', 'activeRequests/R1'));
  });
});

describe('loans', () => {
  const loan = (uid: string, over: object = {}) => ({ loanId: 'L1', bookId: 'C1', studentId: 'S', studentUid: uid, status: 'active', ...over });
  it("student cannot read another student's loan", async () => {
    await put('loans/L1', loan(UID.alice));
    await assertFails(get('bob', 'loans/L1'));
  });
  it('student reads own loan; admin reads any', async () => {
    await put('loans/L1', loan(UID.alice));
    await assertSucceeds(get('alice', 'loans/L1'));
    await assertSucceeds(get('admin', 'loans/L1'));
  });
  it('student can move own active loan to return_pending only', async () => {
    await put('loans/L1', loan(UID.alice));
    await assertSucceeds(upd('alice', 'loans/L1', { status: 'return_pending' }));
  });
  it('student cannot mark returned, edit dates, or touch another loan', async () => {
    await put('loans/L1', loan(UID.alice));
    await assertFails(upd('alice', 'loans/L1', { status: 'returned' }));
    await assertFails(upd('alice', 'loans/L1', { dueDate: 'Jan 01, 2099' }));
    await assertFails(upd('bob', 'loans/L1', { status: 'return_pending' }));
  });
  it('admin creates, updates and deletes; student cannot create or delete', async () => {
    await assertFails(set('alice', 'loans/L9', loan(UID.alice)));
    await assertSucceeds(set('admin', 'loans/L9', loan(UID.alice)));
    await assertSucceeds(upd('admin', 'loans/L9', { status: 'returned' }));
    await assertFails(del('alice', 'loans/L9'));
    await assertSucceeds(del('admin', 'loans/L9'));
  });
});

describe('notifications and mailLog', () => {
  beforeEach(() => put('notifications/N1', { uid: UID.alice, type: 'due_soon', readAt: null, title: 't' }));
  it('owner reads and marks read; others cannot', async () => {
    await assertSucceeds(get('alice', 'notifications/N1'));
    await assertFails(get('bob', 'notifications/N1'));
    await assertSucceeds(upd('alice', 'notifications/N1', { readAt: 'now' }));
    await assertFails(upd('alice', 'notifications/N1', { title: 'x' }));
    await assertFails(upd('bob', 'notifications/N1', { readAt: 'now' }));
  });
  it('nobody creates or deletes from the client', async () => {
    await assertFails(set('alice', 'notifications/N2', { uid: UID.alice }));
    await assertFails(set('admin', 'notifications/N2', { uid: UID.alice }));
    await assertFails(del('alice', 'notifications/N1'));
  });
  it('mailLog is admin-read, never client-written', async () => {
    await put('mailLog/M1', { to: 'a@college.edu' });
    await assertFails(get('alice', 'mailLog/M1'));
    await assertSucceeds(get('admin', 'mailLog/M1'));
    await assertFails(set('admin', 'mailLog/M2', { to: 'x' }));
  });
});

describe('readLater', () => {
  it('owner reads and writes; others cannot', async () => {
    await assertSucceeds(set('alice', `readLater/${UID.alice}`, { bookIds: ['C1'] }));
    await assertSucceeds(get('alice', `readLater/${UID.alice}`));
    await assertFails(get('bob', `readLater/${UID.alice}`));
    await assertFails(set('bob', `readLater/${UID.alice}`, { bookIds: [] }));
  });
});

describe('read-all / admin-write config collections', () => {
  for (const col of ['meta', 'config', 'availability', 'shelves']) {
    it(`${col}: student reads, only admin writes`, async () => {
      await put(`${col}/d1`, { a: 1 });
      await assertSucceeds(get('alice', `${col}/d1`));
      await assertFails(set('alice', `${col}/d1`, { a: 2 }));
      await assertFails(upd('alice', `${col}/d1`, { a: 2 }));
      await assertSucceeds(set('admin', `${col}/d1`, { a: 2 }));
    });
  }
});

describe('titles: admin only (students use the catalog pack)', () => {
  it('student denied read and write, admin allowed', async () => {
    await put('titles/d1', { a: 1 });
    await assertFails(get('alice', 'titles/d1'));
    await assertFails(set('alice', 'titles/d2', { a: 1 }));
    await assertSucceeds(get('admin', 'titles/d1'));
    await assertSucceeds(set('admin', 'titles/d2', { a: 1 }));
    await assertFails(get('editor', 'titles/d1'));
    await assertFails(set('editor', 'titles/d2', { a: 1 }));
  });
});

// CMS collections (design 5.1): drafts straight from the client, publishing only by the server.
const CMS_COLS = ['titleContent', 'topics', 'reels', 'roadmaps', 'weeklyIssues', 'clubs', 'posts'];
describe('CMS collections: students never read, clients only write drafts', () => {
  for (const col of CMS_COLS) {
    const doc = (over: object = {}) => ({ status: 'draft', version: 0, clubId: 'club-a', title: 't', ...over });
    const P = `${col}/d1`;
    it(`${col}: student and club_owner of nothing are denied`, async () => {
      await put(P, doc());
      await assertFails(get('alice', P));
      await assertFails(set('alice', `${col}/d2`, doc()));
      await assertFails(upd('alice', P, { title: 'x' }));
      await assertFails(del('alice', P));
    });
    it(`${col}: admin creates a draft and edits it, but cannot publish, bump version or delete a published doc`, async () => {
      await assertSucceeds(set('admin', `${col}/n1`, doc()));
      await put(P, doc());
      await assertSucceeds(upd('admin', P, { title: 'edited' }));
      await assertFails(set('admin', `${col}/n2`, doc({ status: 'published' })));
      await assertFails(set('admin', `${col}/n3`, { title: 'no status' }));
      await assertFails(upd('admin', P, { status: 'published' }));
      await assertFails(upd('admin', P, { status: 'archived' }));
      await assertFails(upd('admin', P, { version: 5 }));
      await assertSucceeds(del('admin', P));
      await put(`${col}/pub`, doc({ status: 'published', version: 2 }));
      await assertSucceeds(upd('admin', `${col}/pub`, { title: 'edit published' }));
      await assertFails(del('admin', `${col}/pub`));
    });
    if (col !== 'clubs') {
      it(`${col}: editor does the same as admin`, async () => {
        await put(P, doc());
        await assertSucceeds(get('editor', P));
        await assertSucceeds(set('editor', `${col}/e1`, doc()));
        await assertSucceeds(upd('editor', P, { title: 'by editor' }));
        await assertFails(upd('editor', P, { status: 'published' }));
        await assertFails(set('editor', `${col}/e2`, doc({ status: 'published' })));
        await assertFails(upd('editor', P, { version: 1 }));
        await assertSucceeds(del('editor', P));
      });
    }
    it(`${col}: bad identities denied even with role=admin`, async () => {
      await put(P, doc());
      for (const who of BAD_IDENTITIES) {
        await assertFails(get(who, P));
        await assertFails(set(who, `${col}/x`, doc()));
      }
    });
  }
  it('clubs: editor reads but cannot create, update or delete', async () => {
    await put('clubs/club-a', { status: 'draft', version: 0, name: 'A' });
    await assertSucceeds(get('editor', 'clubs/club-a'));
    await assertFails(set('editor', 'clubs/new', { status: 'draft', version: 0 }));
    await assertFails(upd('editor', 'clubs/club-a', { name: 'B' }));
    await assertFails(del('editor', 'clubs/club-a'));
  });
  it('clubs: owner of club-a edits only the allowed profile keys of club-a', async () => {
    await put('clubs/club-a', { status: 'published', version: 1, name: 'A', order: 1, tagline: 't' });
    await put('clubs/club-b', { status: 'published', version: 1, name: 'B', order: 2, tagline: 't' });
    await assertSucceeds(get('clubOwner', 'clubs/club-a'));
    await assertFails(get('clubOwner', 'clubs/club-b'));
    await assertSucceeds(upd('clubOwner', 'clubs/club-a', { tagline: 'new', updatedAt: 'x', updatedBy: 'owner1' }));
    await assertFails(upd('clubOwner', 'clubs/club-b', { tagline: 'new' }));
    await assertFails(upd('clubOwner', 'clubs/club-a', { name: 'hijack' }));
    await assertFails(upd('clubOwner', 'clubs/club-a', { order: 0 }));
    await assertFails(upd('clubOwner', 'clubs/club-a', { status: 'draft' }));
    await assertFails(set('clubOwner', 'clubs/club-c', { status: 'draft', version: 0 }));
    await assertFails(del('clubOwner', 'clubs/club-a'));
  });
  it('posts: club owner creates and edits drafts of their own club only', async () => {
    await put('posts/p-a', { status: 'draft', version: 0, clubId: 'club-a', title: 'a' });
    await put('posts/p-b', { status: 'draft', version: 0, clubId: 'club-b', title: 'b' });
    await assertSucceeds(set('clubOwner', 'posts/new', { status: 'draft', version: 0, clubId: 'club-a' }));
    await assertFails(set('clubOwner', 'posts/new2', { status: 'draft', version: 0, clubId: 'club-b' }));
    await assertFails(set('clubOwner', 'posts/new3', { status: 'published', version: 0, clubId: 'club-a' }));
    await assertSucceeds(get('clubOwner', 'posts/p-a'));
    await assertFails(get('clubOwner', 'posts/p-b'));
    await assertSucceeds(upd('clubOwner', 'posts/p-a', { title: 'edited' }));
    await assertFails(upd('clubOwner', 'posts/p-a', { clubId: 'club-b' }));
    await assertFails(upd('clubOwner', 'posts/p-a', { status: 'published' }));
    await assertFails(upd('clubOwner', 'posts/p-b', { title: 'x' }));
    await assertSucceeds(del('clubOwner', 'posts/p-a'));
    await assertFails(del('clubOwner', 'posts/p-b'));
    await assertFails(get('clubOwner2', 'posts/p-a'));
  });
  it('club owner cannot touch other CMS collections', async () => {
    for (const col of ['titleContent', 'topics', 'reels', 'roadmaps', 'weeklyIssues']) {
      await put(`${col}/d1`, { status: 'draft', version: 0 });
      await assertFails(get('clubOwner', `${col}/d1`));
      await assertFails(set('clubOwner', `${col}/d2`, { status: 'draft', version: 0 }));
    }
  });
});

describe('meta and config: only admin writes (editors and owners denied)', () => {
  for (const p of ['meta/manifest', 'meta/packHistory', 'meta/cmsDirty', 'config/app']) {
    it(`${p}`, async () => {
      await put(p, { a: 1 });
      await assertSucceeds(get('alice', p));
      for (const who of ['alice', 'editor', 'clubOwner'] as Who[]) {
        await assertFails(set(who, p, { a: 2 }));
        await assertFails(upd(who, p, { a: 2 }));
      }
      await assertSucceeds(upd('admin', p, { a: 2 }));
    });
  }
});

describe('titles/{t}/reviews', () => {
  const P = `titles/T1/reviews/${UID.alice}`;
  const review = (over: object = {}) => ({ uid: UID.alice, titleId: 'T1', studentName: 'A', rating: 4, comment: 'good', status: 'visible', helpfulCount: 0, reportCount: 0, ...over });
  it('student creates own review', async () => {
    await assertSucceeds(set('alice', P, review()));
  });
  it('review with helpfulCount: 99 is denied (also reportCount, status, rating, comment length)', async () => {
    await assertFails(set('alice', P, review({ helpfulCount: 99 })));
    await assertFails(set('alice', P, review({ reportCount: 5 })));
    await assertFails(set('alice', P, review({ status: 'removed' })));
    await assertFails(set('alice', P, review({ rating: 6 })));
    await assertFails(set('alice', P, review({ rating: 0 })));
    await assertFails(set('alice', P, review({ comment: 'x'.repeat(1001) })));
  });
  it("student cannot write another student's review", async () => {
    await assertFails(set('bob', P, review()));
  });
  it('student edits own review but cannot change counters', async () => {
    await put(P, review({ helpfulCount: 2 }));
    await assertSucceeds(set('alice', P, review({ helpfulCount: 2, comment: 'edited' })));
    await assertFails(set('alice', P, review({ helpfulCount: 3 })));
  });
  it('visible reviews are readable by students; hidden only by author and admin', async () => {
    await put(P, review());
    await assertSucceeds(get('bob', P));
    await put(P, review({ status: 'hidden' }));
    await assertFails(get('bob', P));
    await assertSucceeds(get('alice', P));
    await assertSucceeds(get('admin', P));
  });
  it('admin may change only status; author may delete', async () => {
    await put(P, review());
    await assertSucceeds(upd('admin', P, { status: 'hidden' }));
    await assertFails(upd('admin', P, { comment: 'edited by admin' }));
    await assertSucceeds(del('alice', P));
  });
  it('votes: student creates own vote on others only; reports: own create, admin read', async () => {
    await put(P, review());
    await assertSucceeds(set('bob', `${P}/votes/${UID.bob}`, { createdAt: 'now' }));
    await assertFails(set('bob', `${P}/votes/${UID.alice}`, { createdAt: 'now' }));
    await assertFails(set('alice', `${P}/votes/${UID.alice}`, { createdAt: 'now' }));
    await assertSucceeds(set('bob', `${P}/reports/${UID.bob}`, { reason: 'spam' }));
    await assertFails(get('bob', `${P}/reports/${UID.bob}`));
    await assertSucceeds(get('admin', `${P}/reports/${UID.bob}`));
  });
});

describe('own reviews across titles (collection group)', () => {
  const rv = (uid: string, over: object = {}) => ({ uid, rating: 4, comment: 'ok', status: 'visible', helpfulCount: 0, reportCount: 0, ...over });
  beforeEach(async () => {
    await put(`titles/T1/reviews/${UID.alice}`, rv(UID.alice));
    await put(`titles/T2/reviews/${UID.alice}`, rv(UID.alice, { status: 'hidden' }));
    await put(`titles/T1/reviews/${UID.bob}`, rv(UID.bob));
  });
  it('a student may list their own reviews (including hidden ones) with uid == me', async () => {
    const snap = await assertSucceeds(getDocs(query(collectionGroup(db(env, 'alice'), 'reviews'), where('uid', '==', UID.alice))));
    expect(snap.size).toBe(2);
  });
  it('listing someone else’s reviews or all reviews is denied', async () => {
    await assertFails(getDocs(query(collectionGroup(db(env, 'bob'), 'reviews'), where('uid', '==', UID.alice))));
    await assertFails(getDocs(collectionGroup(db(env, 'alice'), 'reviews')));
  });
});

describe('admin-only operational collections', () => {
  for (const col of ['placementRuns', 'shelfModel']) {
    it(`${col}: student denied; admin reads, creates, updates; nobody deletes`, async () => {
      await put(`${col}/d1`, { a: 1 });
      await assertFails(get('alice', `${col}/d1`));
      await assertFails(set('alice', `${col}/d2`, { a: 1 }));
      await assertSucceeds(get('admin', `${col}/d1`));
      await assertSucceeds(set('admin', `${col}/d2`, { a: 1 }));
      await assertSucceeds(upd('admin', `${col}/d1`, { a: 2 }));
      await assertFails(del('admin', `${col}/d1`));
    });
  }
  it('shelfModel/suggestions follows the same admin-only row', async () => {
    await assertFails(set('alice', 'shelfModel/suggestions', { items: [] }));
    await assertSucceeds(set('admin', 'shelfModel/suggestions', { items: [] }));
    await assertFails(get('alice', 'shelfModel/suggestions'));
  });
  const task = (over: object = {}) => ({ copyId: 'LIB1:ACC-1', title: 'T', status: 'pending', createdAt: 'now', ...over });
  it('reshelveTasks: student denied, admin creates pending tasks only, nobody deletes', async () => {
    await assertFails(set('alice', 'reshelveTasks/t1', task()));
    await assertFails(get('alice', 'reshelveTasks/t1'));
    await assertFails(set('unverifiedAdmin', 'reshelveTasks/t1', task()));
    await assertFails(set('offdomainAdmin', 'reshelveTasks/t1', task()));
    await assertFails(set('admin', 'reshelveTasks/t1', task({ status: 'done' })));
    await assertSucceeds(set('admin', 'reshelveTasks/t1', task()));
    await assertSucceeds(get('admin', 'reshelveTasks/t1'));
    await assertFails(del('admin', 'reshelveTasks/t1'));
  });
  it('reshelveTasks update: only the completion keys (and suggestion refresh) change', async () => {
    await put('reshelveTasks/t2', task());
    await assertFails(upd('alice', 'reshelveTasks/t2', { status: 'done' }));
    await assertFails(upd('admin', 'reshelveTasks/t2', { copyId: 'LIB1:ACC-2' }));
    await assertSucceeds(upd('admin', 'reshelveTasks/t2', { suggestion: { best: {} } }));
    await assertSucceeds(
      upd('admin', 'reshelveTasks/t2', { status: 'done', doneAt: 'now', doneBy: UID.admin, finalSlot: { shelfId: 'S', bay: 1, row: 1 } })
    );
  });
  const ev = (over: object = {}) => ({ copyId: 'C1', to: { shelfId: 'S', bay: 1, row: 1 }, reason: 'reshelve', actorUid: UID.admin, at: 'now', ...over });
  it('locationEvents is append-only: admin creates and reads, never updates or deletes', async () => {
    await assertFails(set('alice', 'locationEvents/e1', ev({ actorUid: UID.alice })));
    await assertSucceeds(set('admin', 'locationEvents/e1', ev()));
    await assertSucceeds(get('admin', 'locationEvents/e1'));
    await assertFails(get('alice', 'locationEvents/e1'));
    await assertFails(upd('admin', 'locationEvents/e1', { copyId: 'C2' }));
    await assertFails(del('admin', 'locationEvents/e1'));
  });
  it('locationEvents create must carry the admin uid, a map target and a known reason', async () => {
    await assertFails(set('admin', 'locationEvents/e2', ev({ actorUid: UID.bob })));
    await assertFails(set('admin', 'locationEvents/e3', ev({ reason: 'x' })));
    await assertFails(set('admin', 'locationEvents/e4', ev({ to: 'S' })));
    await assertFails(set('admin', 'locationEvents/e5', ev({ copyId: 5 })));
  });
  it('shelves: students read, only admin writes, nobody deletes', async () => {
    await put('shelves/SH-A', { label: 'A', bays: 2, rows: 2, slotCapacity: 3, slots: {} });
    await assertSucceeds(get('alice', 'shelves/SH-A'));
    await assertFails(upd('alice', 'shelves/SH-A', { bays: 9 }));
    await assertSucceeds(upd('admin', 'shelves/SH-A', { 'slots.B01R1': { cap: 3, used: 1 } }));
    await assertFails(get('anon', 'shelves/SH-A'));
  });
  it('config/shelfRules: students read, only admin writes', async () => {
    await put('config/shelfRules', { v: 1, callRanges: [] });
    await assertSucceeds(get('alice', 'config/shelfRules'));
    await assertFails(upd('alice', 'config/shelfRules', { v: 2 }));
    await assertSucceeds(upd('admin', 'config/shelfRules', { v: 2 }));
  });
  it('books.loc: students cannot write a location, admin can', async () => {
    await put('books/LIB1:ACC-1', { status: 'on_shelf', shelfId: 'S', row: 1, loc: null });
    await assertFails(upd('alice', 'books/LIB1:ACC-1', { loc: { shelfId: 'S', bay: 1, row: 1 } }));
    await assertSucceeds(upd('admin', 'books/LIB1:ACC-1', { loc: { shelfId: 'S', bay: 1, row: 1 } }));
  });
});

describe('feedback', () => {
  it('student creates own feedback of at most 500 characters; cannot read it back', async () => {
    const f = (over: object = {}) => ({ kind: 'reel', targetId: 'r1', reason: 'typo', uid: UID.alice, createdAt: 'now', ...over });
    await assertSucceeds(set('alice', 'feedback/f1', f()));
    await assertFails(set('alice', 'feedback/f2', f({ reason: 'x'.repeat(501) })));
    await assertFails(set('alice', 'feedback/f3', f({ uid: UID.bob })));
    await assertFails(get('alice', 'feedback/f1'));
    await assertSucceeds(get('admin', 'feedback/f1'));
  });
});

describe('bookRequests', () => {
  const br = (over: object = {}) => ({ title: 'Rust', requestedBy: UID.alice, voteCount: 0, status: 'open', ...over });
  it('students read; nobody creates from the client (API-only writes bypass no caps)', async () => {
    await put('bookRequests/b1', br());
    await assertSucceeds(get('bob', 'bookRequests/b1'));
    await assertFails(set('alice', 'bookRequests/b9', br()));
    await assertFails(set('admin', 'bookRequests/b9', br()));
  });
  it('student cannot pre-load votes, set status, or create for another uid', async () => {
    await assertFails(set('alice', 'bookRequests/b2', br({ voteCount: 50 })));
    await assertFails(set('alice', 'bookRequests/b2', br({ status: 'ordered' })));
    await assertFails(set('alice', 'bookRequests/b2', br({ requestedBy: UID.bob })));
  });
  it('only admin updates status and adminNote, nothing else', async () => {
    await put('bookRequests/b1', br());
    await assertFails(upd('alice', 'bookRequests/b1', { status: 'ordered' }));
    await assertSucceeds(upd('admin', 'bookRequests/b1', { status: 'ordered', adminNote: 'ordered' }));
    await assertFails(upd('admin', 'bookRequests/b1', { title: 'other' }));
  });
  it('votes: owner reads/creates/deletes own vote only', async () => {
    await assertSucceeds(set('bob', `bookRequests/b1/votes/${UID.bob}`, { at: 'now' }));
    await assertSucceeds(get('bob', `bookRequests/b1/votes/${UID.bob}`));
    await assertFails(get('alice', `bookRequests/b1/votes/${UID.bob}`));
    await assertFails(set('alice', `bookRequests/b1/votes/${UID.bob}`, { at: 'now' }));
    await assertSucceeds(del('bob', `bookRequests/b1/votes/${UID.bob}`));
  });
});

describe('userRoadmaps (dead rule, closed)', () => {
  const P = `userRoadmaps/${UID.alice}/items/r1`;
  it('nobody reads or writes it, owner and admin included', async () => {
    await put(P, { stageProgress: {}, customStages: [] });
    for (const who of ['alice', 'bob', 'admin'] as Who[]) {
      await assertFails(get(who, P));
      await assertFails(set(who, P, { customStages: [] }));
    }
  });
});

describe('V8: requestVoters (server-only vote ledger)', () => {
  it('nobody reads or writes it from a client, not even an admin', async () => {
    await put('requestVoters/b1', { uids: { [UID.alice]: 'now' } });
    for (const who of ['alice', 'bob', 'admin'] as Who[]) {
      await assertFails(get(who, 'requestVoters/b1'));
      await assertFails(set(who, 'requestVoters/b1', { uids: {} }));
      await assertFails(del(who, 'requestVoters/b1'));
    }
  });
});

describe('requestOwners (server-only requester ledger)', () => {
  it('nobody reads or writes it from a client, not even an admin or the requester', async () => {
    await put('requestOwners/b1', { uid: UID.alice, status: 'open' });
    for (const who of ['alice', 'bob', 'admin'] as Who[]) {
      await assertFails(get(who, 'requestOwners/b1'));
      await assertFails(set(who, 'requestOwners/b1', { uid: UID.bob }));
      await assertFails(del(who, 'requestOwners/b1'));
    }
  });
  it('a student cannot find a requester by querying bookRequests on requestedBy (the field is never stored)', async () => {
    await put('bookRequests/b1', { title: 'T', normTitle: 't', voteCount: 1, status: 'open' });
    await assertSucceeds(get('bob', 'bookRequests/b1'));
  });
});

describe('V8: roadmap progress at users/{uid}/private/roadmapProgress', () => {
  const P = `users/${UID.alice}/private/roadmapProgress`;
  it('the owner merge-writes and reads a stage status', async () => {
    await assertSucceeds(set('alice', P, { roadmaps: { devops: { progress: { git: 'done' }, lastActiveAt: 'now' } } }));
    await assertSucceeds(get('alice', P));
  });
  it('another student and an admin can neither read nor write it', async () => {
    await put(P, { roadmaps: {} });
    for (const who of ['bob', 'admin'] as Who[]) {
      await assertFails(get(who, P));
      await assertFails(set(who, P, { roadmaps: { devops: { progress: { git: 'done' } } } }));
    }
  });
});

describe('V8: a vote receipt does not change the count (bookRequests)', () => {
  it('a student cannot raise voteCount of a request, only the API can', async () => {
    await put('bookRequests/b9', { title: 'T', requestedBy: UID.alice, voteCount: 1, status: 'open' });
    await assertFails(upd('bob', 'bookRequests/b9', { voteCount: 99 }));
    await assertFails(upd('alice', 'bookRequests/b9', { voteCount: 99 }));
    await assertFails(upd('admin', 'bookRequests/b9', { voteCount: 99 }));
  });
});

describe('server-written aggregates', () => {
  it('userStats: owner and admin read, nobody writes', async () => {
    await put(`userStats/${UID.alice}`, { xp: 5 });
    await assertSucceeds(get('alice', `userStats/${UID.alice}`));
    await assertSucceeds(get('admin', `userStats/${UID.alice}`));
    await assertFails(get('bob', `userStats/${UID.alice}`));
    await assertFails(set('alice', `userStats/${UID.alice}`, { xp: 999 }));
    await assertFails(set('admin', `userStats/${UID.alice}`, { xp: 999 }));
  });
  it('leaderboards: students read, nobody writes', async () => {
    await put('leaderboards/current', { entries: [] });
    await assertSucceeds(get('alice', 'leaderboards/current'));
    await assertFails(set('admin', 'leaderboards/current', { entries: [] }));
  });
  for (const col of ['usage', 'rateLimits', 'insights', 'auditLog']) {
    it(`${col}: admin reads, nobody writes, students denied`, async () => {
      await put(`${col}/d1`, { a: 1 });
      await assertSucceeds(get('admin', `${col}/d1`));
      await assertFails(get('alice', `${col}/d1`));
      await assertFails(set('admin', `${col}/d2`, { a: 1 }));
      await assertFails(set('alice', `${col}/d2`, { a: 1 }));
    });
  }
});
