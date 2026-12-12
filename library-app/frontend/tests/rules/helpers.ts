import { initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';

export const DOMAIN = 'college.edu';

export async function makeEnv(): Promise<RulesTestEnvironment> {
  // Rules come from firebase.json -> generated firestore.rules (npm run rules:build).
  return initializeTestEnvironment({ projectId: 'demo-library', firestore: { host: '127.0.0.1', port: 8080 } });
}

export type Who =
  | 'admin'
  | 'editor'
  | 'clubOwner'
  | 'clubOwner2'
  | 'alice'
  | 'bob'
  | 'upper'
  | 'unverifiedAdmin'
  | 'offdomainAdmin'
  | 'lookalikeAdmin'
  | 'lookalike2Admin'
  | 'anon';

export const UID = { admin: 'admin1', alice: 'alice1', bob: 'bob1', editor: 'editor1', clubOwner: 'owner1', clubOwner2: 'owner2' } as const;

export function ctx(env: RulesTestEnvironment, who: Who) {
  switch (who) {
    case 'admin':
      return env.authenticatedContext(UID.admin, { email: `admin@${DOMAIN}`, email_verified: true, role: 'admin' });
    case 'editor':
      return env.authenticatedContext(UID.editor, { email: `editor@${DOMAIN}`, email_verified: true, role: 'editor' });
    case 'clubOwner':
      return env.authenticatedContext(UID.clubOwner, { email: `o1@${DOMAIN}`, email_verified: true, role: 'club_owner', clubId: 'club-a' });
    case 'clubOwner2':
      return env.authenticatedContext(UID.clubOwner2, { email: `o2@${DOMAIN}`, email_verified: true, role: 'club_owner', clubId: 'club-b' });
    case 'alice':
      return env.authenticatedContext(UID.alice, { email: `alice@${DOMAIN}`, email_verified: true });
    case 'bob':
      return env.authenticatedContext(UID.bob, { email: `bob@${DOMAIN}`, email_verified: true });
    case 'upper':
      return env.authenticatedContext('upper1', { email: `UPPER@${DOMAIN.toUpperCase()}`, email_verified: true });
    // Every "bad identity" carries role=admin so only the identity checks can stop it.
    case 'unverifiedAdmin':
      return env.authenticatedContext('u2', { email: `x@${DOMAIN}`, email_verified: false, role: 'admin' });
    case 'offdomainAdmin':
      return env.authenticatedContext('u3', { email: 'x@evil.com', email_verified: true, role: 'admin' });
    case 'lookalikeAdmin':
      return env.authenticatedContext('u4', { email: `x@evil.com@${DOMAIN}`, email_verified: true, role: 'admin' });
    case 'lookalike2Admin':
      return env.authenticatedContext('u5', { email: `x@not${DOMAIN}`, email_verified: true, role: 'admin' });
    case 'anon':
      return env.unauthenticatedContext();
  }
}

export const db = (env: RulesTestEnvironment, who: Who) => ctx(env, who).firestore();

/** Writes fixtures with rules disabled. */
export async function seed(env: RulesTestEnvironment, fn: (fs: any) => Promise<void>): Promise<void> {
  await env.withSecurityRulesDisabled(async (c) => fn(c.firestore()));
}
