import { initializeTestEnvironment, assertSucceeds, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc } from 'firebase/firestore';

// Skeleton: rules are enabled in P1 (design section 6). Until then the emulator runs with open rules.
let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-library',
    firestore: { host: '127.0.0.1', port: 8080 }
  });
});
afterAll(async () => {
  await env.cleanup();
});

describe('rules test harness', () => {
  // TODO(P1): replace with real denial tests once firestore.rules exists.
  it('loads without rules and an authenticated write succeeds', async () => {
    const ctx = env.authenticatedContext('u1', { email: 'u1@college.edu', email_verified: true });
    await assertSucceeds(setDoc(doc(ctx.firestore(), 'users/u1'), { role: 'student' }));
  });
});

describe('firestore rules (enabled in P1)', () => {
  it.todo("student cannot read another student's loan");
  it.todo('student cannot self-promote role');
  it.todo('student cannot write books.title');
  it.todo('review with helpfulCount: 99 is denied');
  it.todo('off-domain or unverified token is denied everywhere');
  it.todo('student may set own books.status borrowed -> return_pending only');
});
