// Frontend Configuration & Environment Extension
import { parseAppEnv, resolveDevQuickLogin } from './devLoginFlag';

// Expo inlines only literal `process.env.EXPO_PUBLIC_X` accesses; do not use dynamic lookup.
const APP_ENV = parseAppEnv(process.env.EXPO_PUBLIC_APP_ENV);
const devLogin = resolveDevQuickLogin({
  flag: process.env.EXPO_PUBLIC_ALLOW_DEV_QUICK_LOGIN,
  appEnv: APP_ENV,
  isDev: typeof __DEV__ !== 'undefined' && __DEV__
});
if (devLogin.error) console.error(devLogin.error);
if (devLogin.warning) console.warn(devLogin.warning);

export type DataProviderType = 'mock' | 'firestore';

export const APP_CONFIG = {
  // Active persistence backend ('mock' for local JSON/memory, 'firestore' for live Firebase)
  DATA_PROVIDER: 'firestore' as DataProviderType,
  // Toggle between local mock JSON data and the live FastAPI backend when DATA_PROVIDER === 'mock'
  USE_MOCK_DATA: true,
  APP_ENV,
  // Quick demo account switches; only ever true in a development build running under __DEV__
  ALLOW_DEV_QUICK_LOGIN: devLogin.enabled,
  // Origin only (no /api suffix). Android emulator localhost default; use the LAN IP on real devices
  BACKEND_URL: process.env.EXPO_PUBLIC_BACKEND_URL || 'http://10.0.2.2:8000',
  COLLEGE_DOMAIN: process.env.EXPO_PUBLIC_COLLEGE_DOMAIN || '',
  USE_EMULATORS: process.env.EXPO_PUBLIC_USE_EMULATORS === 'true',
  DEFAULT_MAX_SHELVES: 10,
  DEFAULT_MAX_BOOKS_PER_SHELF: 50,
  INITIAL_CATEGORIES: [
    "Computer Science",
    "Electronics",
    "Physics",
    "Mechanical Engineering",
    "Civil Engineering"
  ]
};
