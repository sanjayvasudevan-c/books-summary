import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  User as FirebaseUser
} from 'firebase/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from '../config/firebase';
import { APP_CONFIG } from '../config/env';
import { IAuthRepository, RegisterInput, UserProfile, UserRole } from '../types';
import { SEEDED_ACCOUNTS, StoredAccount } from './devAccounts';
import { emailInDomain, roleFromClaims, VerificationRequiredError } from './authPolicy';

type AuthListener = (user: UserProfile | null) => void;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERS_COL = 'users';
const pendingKey = (email: string) => `pendingProfile:${email.toLowerCase()}`;

function mapFirebaseAuthError(err: any): string {
  const code = err?.code || '';
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/user-not-found' ||
    code === 'auth/wrong-password'
  ) {
    return 'Invalid email or password.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account with this email already exists.';
  }
  if (code === 'auth/weak-password') {
    return 'Password must be at least 6 characters.';
  }
  if (code === 'auth/invalid-email') {
    return 'Please enter a valid email address.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while reaching Firebase Auth. Check your connection.';
  }
  return err?.message || 'Authentication failed.';
}

/**
 * Local Mock Authentication Manager (when APP_CONFIG.DATA_PROVIDER === 'mock').
 */
class LocalAuthManager implements IAuthRepository {
  private accounts: StoredAccount[] = [...SEEDED_ACCOUNTS];
  private currentUser: UserProfile | null = null;
  private listeners: Set<AuthListener> = new Set();
  private nextStudentNum = 9923;

  getCurrentUser(): UserProfile | null {
    return this.currentUser;
  }

  subscribe(listener: AuthListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notifyListeners() {
    this.listeners.forEach((listener) => {
      try {
        listener(this.currentUser);
      } catch (err) {
        console.warn('Error in auth listener', err);
      }
    });
  }

  async signInWithEmail(email: string, password: string): Promise<UserProfile> {
    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_REGEX.test(cleanEmail)) {
      throw new Error('Please enter a valid email address.');
    }
    if (!password || password.length < 6) {
      throw new Error('Password must be at least 6 characters.');
    }

    const found = this.accounts.find((acc) => acc.profile.email.toLowerCase() === cleanEmail);
    if (!found || found.password !== password) {
      throw new Error('Invalid email or password.');
    }

    this.currentUser = { ...found.profile };
    this.notifyListeners();
    return this.currentUser;
  }

  async registerWithEmail(input: RegisterInput): Promise<UserProfile> {
    const cleanEmail = input.email.trim().toLowerCase();
    const cleanName = input.name.trim();
    const cleanDept = input.department.trim() || 'Computer Science & Eng';

    if (!cleanName) {
      throw new Error('Please enter your full name.');
    }
    if (!EMAIL_REGEX.test(cleanEmail)) {
      throw new Error('Please enter a valid email address.');
    }
    if (!input.password || input.password.length < 6) {
      throw new Error('Password must be at least 6 characters.');
    }

    const exists = this.accounts.some((acc) => acc.profile.email.toLowerCase() === cleanEmail);
    if (exists) {
      throw new Error('An account with this email already exists.');
    }

    const assignedRole: UserRole = input.role || 'student';
    const assignedId =
      input.studentId?.trim() ||
      (assignedRole === 'admin' ? `STAFF-${this.nextStudentNum++}` : `STU-${this.nextStudentNum++}`);

    const profile: UserProfile = {
      uid: `uid-${assignedRole === 'admin' ? 'adm' : 'stu'}-${Date.now()}`,
      email: cleanEmail,
      name: cleanName,
      studentId: assignedId.toUpperCase(),
      department: cleanDept,
      role: assignedRole,
      createdAt: new Date().toISOString()
    };

    this.accounts.push({ profile, password: input.password });
    this.currentUser = { ...profile };
    this.notifyListeners();
    return this.currentUser;
  }

  async signOut(): Promise<void> {
    this.currentUser = null;
    this.notifyListeners();
  }

  // Defined only when dev quick-login is on (see constructor).
  switchRoleForDev?: (role: UserRole) => Promise<UserProfile | null>;

  constructor() {
    if (APP_CONFIG.ALLOW_DEV_QUICK_LOGIN) {
      this.switchRoleForDev = (role) => this.switchRoleForDevImpl(role);
    }
  }

  private async switchRoleForDevImpl(role: UserRole): Promise<UserProfile | null> {
    const targetEmail = role === 'admin' ? 'librarian@college.edu' : 'raghu@college.edu';
    const found = this.accounts.find((acc) => acc.profile.email === targetEmail);
    if (!found) return null;

    this.currentUser = { ...found.profile };
    this.notifyListeners();
    return this.currentUser;
  }
}

/**
 * Live Firebase Authentication + Firestore `users/{uid}` profile manager.
 *
 * Identity rules (see firestore.rules.tmpl): only verified college-domain users get any data access, and the
 * role is the `role` custom claim (granted by the admin-only roles route or backend/scripts/set_admin.py).
 * `users/{uid}.role` is display-only and is always written as 'student'.
 */
class FirebaseAuthManager implements IAuthRepository {
  private currentUser: UserProfile | null = null;
  private listeners: Set<AuthListener> = new Set();
  private authUnsub: (() => void) | null = null;

  constructor() {
    if (APP_CONFIG.ALLOW_DEV_QUICK_LOGIN) {
      this.switchRoleForDev = (role) => this.switchRoleForDevImpl(role);
    }
    this.initAuthListener();
  }

  /** Loads (or, on first verified sign-in, creates) the profile; the effective role comes from the claim. */
  private async buildProfile(fbUser: FirebaseUser): Promise<UserProfile> {
    // Force a refresh so a freshly granted/revoked claim applies on this sign-in.
    const token = await fbUser.getIdTokenResult(true);
    const role = roleFromClaims(token.claims as Record<string, unknown>);
    const userRef = doc(db, USERS_COL, fbUser.uid);
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      return { ...(snap.data() as UserProfile), role };
    }

    const email = (fbUser.email || '').toLowerCase();
    let pending: { name?: string; studentId?: string; department?: string } = {};
    try {
      const raw = await AsyncStorage.getItem(pendingKey(email));
      if (raw) pending = JSON.parse(raw);
    } catch {
      // fall back to defaults
    }
    const profile: UserProfile = {
      uid: fbUser.uid,
      email,
      name: pending.name || fbUser.displayName || email.split('@')[0] || 'Student',
      studentId: (pending.studentId || `STU-${fbUser.uid.slice(0, 4)}`).toUpperCase(),
      department: pending.department || 'Computer Science & Eng',
      role: 'student',
      createdAt: new Date().toISOString()
    };
    try {
      await setDoc(userRef, profile);
      await AsyncStorage.removeItem(pendingKey(email));
    } catch (err) {
      console.warn('Could not create user profile:', err);
    }
    return { ...profile, role };
  }

  private initAuthListener() {
    if (this.authUnsub) return;
    this.authUnsub = onAuthStateChanged(auth, async (fbUser) => {
      // Unverified accounts are treated as signed out until they verify.
      if (!fbUser || !fbUser.emailVerified) {
        this.currentUser = null;
        this.notifyListeners();
        return;
      }

      try {
        this.currentUser = await this.buildProfile(fbUser);
      } catch (err) {
        console.warn('Error loading Firestore user profile:', err);
      }

      this.notifyListeners();
    });
  }

  getCurrentUser(): UserProfile | null {
    return this.currentUser;
  }

  subscribe(listener: AuthListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notifyListeners() {
    this.listeners.forEach((listener) => {
      try {
        listener(this.currentUser);
      } catch (err) {
        console.warn('Error in Firebase auth listener', err);
      }
    });
  }

  private async requireVerified(fbUser: FirebaseUser, email: string): Promise<void> {
    if (fbUser.emailVerified) return;
    try {
      await sendEmailVerification(fbUser);
    } catch {
      // rate limited or offline: the user can retry sign-in to get another link
    }
    await firebaseSignOut(auth);
    throw new VerificationRequiredError(
      `Please verify your email address. We have sent a verification link to ${email}. Then sign in again.`
    );
  }

  async signInWithEmail(email: string, password: string): Promise<UserProfile> {
    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_REGEX.test(cleanEmail)) {
      throw new Error('Please enter a valid email address.');
    }
    if (!password || password.length < 6) {
      throw new Error('Password must be at least 6 characters.');
    }

    let cred;
    try {
      cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
    } catch (err: any) {
      throw new Error(mapFirebaseAuthError(err));
    }
    await this.requireVerified(cred.user, cleanEmail);
    try {
      this.currentUser = await this.buildProfile(cred.user);
    } catch (err: any) {
      throw new Error(mapFirebaseAuthError(err));
    }
    this.notifyListeners();
    return this.currentUser;
  }

  async registerWithEmail(input: RegisterInput): Promise<UserProfile> {
    const cleanEmail = input.email.trim().toLowerCase();
    const cleanName = input.name.trim();
    const cleanDept = input.department.trim() || 'Computer Science & Eng';

    if (!cleanName) {
      throw new Error('Please enter your full name.');
    }
    if (!EMAIL_REGEX.test(cleanEmail)) {
      throw new Error('Please enter a valid email address.');
    }
    if (!emailInDomain(cleanEmail, APP_CONFIG.COLLEGE_DOMAIN)) {
      throw new Error(`Please use your @${APP_CONFIG.COLLEGE_DOMAIN} college email.`);
    }
    if (!input.password || input.password.length < 6) {
      throw new Error('Password must be at least 6 characters.');
    }

    let cred;
    try {
      cred = await createUserWithEmailAndPassword(auth, cleanEmail, input.password);
    } catch (err: any) {
      throw new Error(mapFirebaseAuthError(err));
    }
    // The profile is created on the first verified sign-in (rules deny everything to unverified users).
    // Roles are never client-supplied: the claim is the only authority.
    await AsyncStorage.setItem(
      pendingKey(cleanEmail),
      JSON.stringify({ name: cleanName, studentId: input.studentId?.trim(), department: cleanDept })
    );
    try {
      await sendEmailVerification(cred.user);
    } catch {
      // the next sign-in attempt re-sends the link
    }
    await firebaseSignOut(auth);
    throw new VerificationRequiredError(
      `Account created. We have sent a verification link to ${cleanEmail}. Verify it, then sign in.`
    );
  }

  async signOut(): Promise<void> {
    await firebaseSignOut(auth);
    this.currentUser = null;
    this.notifyListeners();
  }

  // Assigned in the constructor only when dev quick-login is on, so it is undefined in release.
  switchRoleForDev?: (role: UserRole) => Promise<UserProfile | null>;

  private async switchRoleForDevImpl(role: UserRole): Promise<UserProfile | null> {
    // Dev accounts must exist in the Auth emulator with their claim: run `npm run seed:emulator`.
    const seeded = SEEDED_ACCOUNTS.find((a) => a.profile.role === role);
    if (!seeded) return null;
    return this.signInWithEmail(seeded.profile.email, seeded.password);
  }
}

export const AuthService: IAuthRepository =
  APP_CONFIG.DATA_PROVIDER === 'firestore'
    ? new FirebaseAuthManager()
    : new LocalAuthManager();
