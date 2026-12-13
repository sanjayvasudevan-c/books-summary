import { Platform } from 'react-native';
import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import { Auth, getAuth, initializeAuth, connectAuthEmulator, Persistence } from 'firebase/auth';
import { Firestore, getFirestore, initializeFirestore, connectFirestoreEmulator } from 'firebase/firestore';
import { Analytics, getAnalytics, isSupported } from 'firebase/analytics';
import { APP_CONFIG } from './env';
import { FirebaseEnvValues, FirebaseWebConfig, hasMixedProject, resolveEmulatorHost, resolveFirebaseConfig } from './firebaseEnv';

// Firebase web config: EXPO_PUBLIC_FIREBASE_* values from .env win; anything unset falls back to
// the project the app shipped with (library-5f8b2). See frontend/.env.example and docs/handoff/FIREBASE.md.
const SHIPPED_FIREBASE_CONFIG: FirebaseWebConfig = {
  apiKey: "AIzaSyBadvR3ChdJ0M1xd6HB7VaIwAXvaBVKAO8",
  authDomain: "library-5f8b2.firebaseapp.com",
  projectId: "library-5f8b2",
  storageBucket: "library-5f8b2.firebasestorage.app",
  messagingSenderId: "82765761555",
  appId: "1:82765761555:web:c613465c46d21c5822c3e6",
  measurementId: "G-V44ZK1WGRQ"
};

// Literal reads only: Expo inlines EXPO_PUBLIC_* at build time.
const FIREBASE_ENV: FirebaseEnvValues = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID
};

if (hasMixedProject(FIREBASE_ENV, SHIPPED_FIREBASE_CONFIG)) {
  console.error(
    'EXPO_PUBLIC_FIREBASE_PROJECT_ID points at another project but its API key, app id or sender id is missing; set all of them from the Firebase console.'
  );
}

export const firebaseConfig: FirebaseWebConfig = resolveFirebaseConfig(FIREBASE_ENV, SHIPPED_FIREBASE_CONFIG);

const app: FirebaseApp =
  getApps().length > 0
    ? getApp()
    : initializeApp(APP_CONFIG.USE_EMULATORS ? { ...firebaseConfig, projectId: 'demo-library' } : firebaseConfig);

// Cross-platform Auth initialization (AsyncStorage on Expo Go / Native, local persistence on Web)
let authInstance: Auth;
if (Platform.OS === 'web') {
  authInstance = getAuth(app);
} else {
  try {
    const firebaseAuthModule = require('firebase/auth') as {
      getReactNativePersistence?: (storage: unknown) => Persistence;
    };
    const AsyncStorage = require('@react-native-async-storage/async-storage').default;
    if (firebaseAuthModule.getReactNativePersistence && AsyncStorage) {
      authInstance = initializeAuth(app, {
        persistence: firebaseAuthModule.getReactNativePersistence(AsyncStorage)
      });
    } else {
      authInstance = getAuth(app);
    }
  } catch {
    authInstance = getAuth(app);
  }
}

// Cross-platform Firestore with auto long-polling fallback for Expo Go React Native WebSocket stability
let dbInstance: Firestore;
try {
  dbInstance = initializeFirestore(app, {
    experimentalAutoDetectLongPolling: true
  });
} catch {
  dbInstance = getFirestore(app);
}

// Local Firebase emulators (dev/test only; no change when EXPO_PUBLIC_USE_EMULATORS is not 'true')
if (APP_CONFIG.USE_EMULATORS) {
  try {
    // Literal read so Expo inlines it; set it to the computer's LAN IP when testing in Expo Go on a phone.
    const emulatorHost = resolveEmulatorHost(process.env.EXPO_PUBLIC_EMULATOR_HOST);
    connectFirestoreEmulator(dbInstance, emulatorHost, 8080);
    connectAuthEmulator(authInstance, `http://${emulatorHost}:9099`, { disableWarnings: true });
  } catch (err) {
    console.warn('Firebase emulator already connected or unavailable:', err);
  }
}

// Web-only Analytics initialization (safe no-op on Android/iOS native); skipped with emulators
export const analyticsPromise: Promise<Analytics | null> =
  Platform.OS === 'web' && !APP_CONFIG.USE_EMULATORS
    ? isSupported()
        .then((supported) => (supported ? getAnalytics(app) : null))
        .catch(() => null)
    : Promise.resolve(null);

export const firebaseApp = app;
export const auth = authInstance;
export const db = dbInstance;
