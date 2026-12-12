jest.mock('../../config/env', () => ({
  APP_CONFIG: { ALLOW_DEV_QUICK_LOGIN: false, DATA_PROVIDER: 'firestore', USE_MOCK_DATA: true, COLLEGE_DOMAIN: 'college.edu' }
}));
jest.mock('../../config/firebase', () => ({ auth: { name: 'auth' }, db: { name: 'db' } }));
jest.mock('firebase/auth', () => ({
  signInWithEmailAndPassword: jest.fn(),
  createUserWithEmailAndPassword: jest.fn(),
  sendEmailVerification: jest.fn().mockResolvedValue(undefined),
  signOut: jest.fn().mockResolvedValue(undefined),
  onAuthStateChanged: jest.fn()
}));
jest.mock('firebase/firestore', () => ({
  doc: jest.fn((_db: unknown, col: string, id: string) => ({ col, id })),
  getDoc: jest.fn(),
  setDoc: jest.fn()
}));

import * as fbAuth from 'firebase/auth';
import * as fs from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AuthService } from '../authService';

// Captured at import time: jest.clearAllMocks() in beforeEach would wipe mock.calls.
const authStateCb = (fbAuth.onAuthStateChanged as jest.Mock).mock.calls[0][1];
const flush = () => new Promise((r) => setTimeout(r, 0));

const fbUser = (over: Record<string, unknown> = {}, claims: Record<string, unknown> = {}) => ({
  uid: 'abcd1234',
  email: 'someone@college.edu',
  emailVerified: true,
  displayName: null,
  getIdTokenResult: jest.fn().mockResolvedValue({ claims }),
  ...over
});
const existingProfile = (role: string) => ({
  exists: () => true,
  data: () => ({ uid: 'abcd1234', email: 'someone@college.edu', name: 'S', role })
});

describe('auth (dev quick-login OFF)', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    (fbAuth.sendEmailVerification as jest.Mock).mockResolvedValue(undefined);
    (fbAuth.signOut as jest.Mock).mockResolvedValue(undefined);
    await AsyncStorage.clear();
  });

  it('has no switchRoleForDev', () => {
    expect(AuthService.switchRoleForDev).toBeUndefined();
  });

  it('does not auto-provision seeded accounts on invalid-credential', async () => {
    (fbAuth.signInWithEmailAndPassword as jest.Mock).mockRejectedValue({ code: 'auth/invalid-credential' });
    await expect(AuthService.signInWithEmail('raghu@college.edu', 'student123')).rejects.toThrow(/invalid email or password/i);
    expect(fbAuth.createUserWithEmailAndPassword).not.toHaveBeenCalled();
  });

  it('role comes from the custom claim, not from the users doc (existing admin keeps working once granted)', async () => {
    (fbAuth.signInWithEmailAndPassword as jest.Mock).mockResolvedValue({ user: fbUser({}, { role: 'admin' }) });
    (fs.getDoc as jest.Mock).mockResolvedValue(existingProfile('student'));
    const p = await AuthService.signInWithEmail('someone@college.edu', 'secret123');
    expect(p.role).toBe('admin');
    expect(fs.setDoc).not.toHaveBeenCalled();
  });

  it('a profile doc that says admin does not make a claim-less user admin', async () => {
    (fbAuth.signInWithEmailAndPassword as jest.Mock).mockResolvedValue({ user: fbUser({}, {}) });
    (fs.getDoc as jest.Mock).mockResolvedValue(existingProfile('admin'));
    const p = await AuthService.signInWithEmail('someone@college.edu', 'secret123');
    expect(p.role).toBe('student');
  });

  it('creates a student profile (never admin) when the users doc is missing, even for librarian@college.edu', async () => {
    (fbAuth.signInWithEmailAndPassword as jest.Mock).mockResolvedValue({
      user: fbUser({ email: 'librarian@college.edu' }, {})
    });
    (fs.getDoc as jest.Mock).mockResolvedValue({ exists: () => false });
    const p = await AuthService.signInWithEmail('librarian@college.edu', 'admin123');
    expect(p.role).toBe('student');
    expect((fs.setDoc as jest.Mock).mock.calls[0][1].role).toBe('student');
  });

  it('auth-state listener: profile creation is student; claim decides the effective role', async () => {
    (fs.getDoc as jest.Mock).mockResolvedValue({ exists: () => false });
    await authStateCb(fbUser({ uid: 'zzzz9999', email: 'librarian@college.edu' }, { role: 'admin' }));
    await flush();
    expect((fs.setDoc as jest.Mock).mock.calls[0][1].role).toBe('student');
    expect(AuthService.getCurrentUser()?.role).toBe('admin');
  });

  it('auth-state listener: an unverified user is treated as signed out', async () => {
    await authStateCb(fbUser({ emailVerified: false }, { role: 'admin' }));
    await flush();
    expect(AuthService.getCurrentUser()).toBeNull();
    expect(fs.getDoc).not.toHaveBeenCalled();
  });

  it('sign-in with an unverified email sends a link, signs out and throws VerificationRequiredError', async () => {
    (fbAuth.signInWithEmailAndPassword as jest.Mock).mockResolvedValue({ user: fbUser({ emailVerified: false }) });
    await expect(AuthService.signInWithEmail('someone@college.edu', 'secret123')).rejects.toMatchObject({
      name: 'VerificationRequiredError'
    });
    expect(fbAuth.sendEmailVerification).toHaveBeenCalled();
    expect(fbAuth.signOut).toHaveBeenCalled();
    expect(fs.setDoc).not.toHaveBeenCalled();
  });

  it('registration: off-domain email is rejected before any account is created', async () => {
    await expect(
      AuthService.registerWithEmail({ email: 'x@gmail.com', password: 'secret123', name: 'X', department: 'CS' })
    ).rejects.toThrow(/college email/i);
    expect(fbAuth.createUserWithEmailAndPassword).not.toHaveBeenCalled();
  });

  it('registration ignores a client-supplied admin role, writes no profile before verification, then signs out', async () => {
    (fbAuth.createUserWithEmailAndPassword as jest.Mock).mockResolvedValue({ user: fbUser({ uid: 'new12345', email: 'x@college.edu', emailVerified: false }) });
    await expect(
      AuthService.registerWithEmail({
        email: 'x@college.edu', password: 'secret123', name: 'X', department: 'CS', studentId: 'S1', role: 'admin'
      } as any)
    ).rejects.toMatchObject({ name: 'VerificationRequiredError' });
    expect(fs.setDoc).not.toHaveBeenCalled();
    expect(fbAuth.sendEmailVerification).toHaveBeenCalled();
    expect(fbAuth.signOut).toHaveBeenCalled();
    const pending = JSON.parse((await AsyncStorage.getItem('pendingProfile:x@college.edu'))!);
    expect(pending.role).toBeUndefined();
    expect(pending.name).toBe('X');
  });

  it('first verified sign-in creates the profile from the pending registration data', async () => {
    await AsyncStorage.setItem('pendingProfile:someone@college.edu', JSON.stringify({ name: 'Real Name', studentId: 'cs-77', department: 'ECE' }));
    (fbAuth.signInWithEmailAndPassword as jest.Mock).mockResolvedValue({ user: fbUser({}, {}) });
    (fs.getDoc as jest.Mock).mockResolvedValue({ exists: () => false });
    const p = await AuthService.signInWithEmail('someone@college.edu', 'secret123');
    expect(p).toMatchObject({ name: 'Real Name', studentId: 'CS-77', department: 'ECE', role: 'student' });
    expect(await AsyncStorage.getItem('pendingProfile:someone@college.edu')).toBeNull();
  });
});
