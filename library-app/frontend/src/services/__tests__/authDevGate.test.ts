jest.mock('../../config/env', () => ({
  APP_CONFIG: { ALLOW_DEV_QUICK_LOGIN: false, DATA_PROVIDER: 'firestore', USE_MOCK_DATA: true }
}));
jest.mock('../../config/firebase', () => ({ auth: { name: 'auth' }, db: { name: 'db' } }));
jest.mock('firebase/auth', () => ({
  signInWithEmailAndPassword: jest.fn(),
  createUserWithEmailAndPassword: jest.fn(),
  signOut: jest.fn(),
  onAuthStateChanged: jest.fn()
}));
jest.mock('firebase/firestore', () => ({
  doc: jest.fn((_db: unknown, col: string, id: string) => ({ col, id })),
  getDoc: jest.fn(),
  setDoc: jest.fn()
}));

import * as fbAuth from 'firebase/auth';
import * as fs from 'firebase/firestore';
import { AuthService } from '../authService';

// Captured at import time: jest.clearAllMocks() in beforeEach would wipe mock.calls.
const authStateCb = (fbAuth.onAuthStateChanged as jest.Mock).mock.calls[0][1];
const flush = () => new Promise((r) => setTimeout(r, 0));

describe('auth dev gate (dev quick-login OFF)', () => {
  beforeEach(() => jest.clearAllMocks());

  it('has no switchRoleForDev', () => {
    expect(AuthService.switchRoleForDev).toBeUndefined();
  });

  it('does not auto-provision seeded accounts on invalid-credential', async () => {
    (fbAuth.signInWithEmailAndPassword as jest.Mock).mockRejectedValue({ code: 'auth/invalid-credential' });
    await expect(AuthService.signInWithEmail('raghu@college.edu', 'student123')).rejects.toThrow(/invalid email or password/i);
    expect(fbAuth.createUserWithEmailAndPassword).not.toHaveBeenCalled();
  });

  it('creates a student profile (never admin) for librarian@college.edu with no users doc (sign-in path)', async () => {
    (fbAuth.signInWithEmailAndPassword as jest.Mock).mockResolvedValue({ user: { uid: 'abcd1234' } });
    (fs.getDoc as jest.Mock).mockResolvedValue({ exists: () => false });
    const p = await AuthService.signInWithEmail('librarian@college.edu', 'admin123');
    expect(p.role).toBe('student');
    expect((fs.setDoc as jest.Mock).mock.calls[0][1].role).toBe('student');
  });

  it('creates a student profile for librarian@college.edu in the auth-state listener path', async () => {
    const cb = authStateCb;
    (fs.getDoc as jest.Mock).mockResolvedValue({ exists: () => false });
    await cb({ uid: 'zzzz9999', email: 'librarian@college.edu', displayName: null });
    await flush();
    expect((fs.setDoc as jest.Mock).mock.calls[0][1].role).toBe('student');
  });

  it('keeps the role from an existing Firestore profile (existing admin keeps working)', async () => {
    (fbAuth.signInWithEmailAndPassword as jest.Mock).mockResolvedValue({ user: { uid: 'adm1' } });
    (fs.getDoc as jest.Mock).mockResolvedValue({
      exists: () => true,
      data: () => ({ uid: 'adm1', email: 'someone@college.edu', role: 'admin' })
    });
    const p = await AuthService.signInWithEmail('someone@college.edu', 'secret123');
    expect(p.role).toBe('admin');
    expect(fs.setDoc).not.toHaveBeenCalled();
  });

  it('registration ignores a client-supplied admin role', async () => {
    (fbAuth.createUserWithEmailAndPassword as jest.Mock).mockResolvedValue({ user: { uid: 'new12345' } });
    const p = await AuthService.registerWithEmail({
      email: 'x@college.edu', password: 'secret123', name: 'X', department: 'CS', studentId: 'S1', role: 'admin'
    } as any);
    expect(p.role).toBe('student');
  });
});
