// Picks the Firebase web config from EXPO_PUBLIC_FIREBASE_* values, falling back to the
// project the app shipped with (library-5f8b2) for any value that is not set.
// Expo inlines only literal `process.env.EXPO_PUBLIC_X` reads, so firebase.ts passes the
// values in; this module stays pure and testable.

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  measurementId?: string;
}

export type FirebaseEnvValues = { [K in keyof FirebaseWebConfig]?: string | undefined };

const clean = (v: string | undefined): string | undefined => {
  const t = typeof v === 'string' ? v.trim() : '';
  return t.length > 0 ? t : undefined;
};

export function resolveFirebaseConfig(env: FirebaseEnvValues, fallback: FirebaseWebConfig): FirebaseWebConfig {
  const projectId = clean(env.projectId);
  // A project set through env without its own domain or bucket gets the standard names for it,
  // so a half-filled .env never mixes two projects.
  const derived = projectId && projectId !== fallback.projectId;
  const out: FirebaseWebConfig = {
    apiKey: clean(env.apiKey) ?? fallback.apiKey,
    authDomain: clean(env.authDomain) ?? (derived ? `${projectId}.firebaseapp.com` : fallback.authDomain),
    projectId: projectId ?? fallback.projectId,
    storageBucket: clean(env.storageBucket) ?? (derived ? `${projectId}.firebasestorage.app` : fallback.storageBucket),
    messagingSenderId: clean(env.messagingSenderId) ?? fallback.messagingSenderId,
    appId: clean(env.appId) ?? fallback.appId
  };
  const measurementId = clean(env.measurementId) ?? (derived ? undefined : fallback.measurementId);
  if (measurementId) out.measurementId = measurementId;
  return out;
}

/** True when a different project is chosen through env but its keys still come from the fallback. */
export function hasMixedProject(env: FirebaseEnvValues, fallback: FirebaseWebConfig): boolean {
  const projectId = clean(env.projectId);
  if (!projectId || projectId === fallback.projectId) return false;
  return !clean(env.apiKey) || !clean(env.appId) || !clean(env.messagingSenderId);
}
