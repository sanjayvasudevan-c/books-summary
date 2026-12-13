import { hasMixedProject, resolveEmulatorHost, resolveFirebaseConfig, FirebaseWebConfig } from '../firebaseEnv';

const shipped: FirebaseWebConfig = {
  apiKey: 'shipped-key',
  authDomain: 'shipped.firebaseapp.com',
  projectId: 'shipped',
  storageBucket: 'shipped.firebasestorage.app',
  messagingSenderId: '111',
  appId: '1:111:web:aaa',
  measurementId: 'G-SHIPPED'
};

describe('resolveFirebaseConfig', () => {
  it('keeps the shipped project when nothing is set', () => {
    expect(resolveFirebaseConfig({}, shipped)).toEqual(shipped);
  });

  it('treats blank values as unset', () => {
    expect(resolveFirebaseConfig({ projectId: '  ', apiKey: '' }, shipped)).toEqual(shipped);
  });

  it('uses every value from env when all are set', () => {
    const env = {
      apiKey: 'k', authDomain: 'mine.firebaseapp.com', projectId: 'mine', storageBucket: 'mine-bucket',
      messagingSenderId: '222', appId: '1:222:web:bbb', measurementId: 'G-MINE'
    };
    expect(resolveFirebaseConfig(env, shipped)).toEqual(env);
  });

  it('derives domain and bucket for a new project and drops the shipped analytics id', () => {
    const out = resolveFirebaseConfig({ projectId: 'mine', apiKey: 'k', appId: 'a', messagingSenderId: 's' }, shipped);
    expect(out.authDomain).toBe('mine.firebaseapp.com');
    expect(out.storageBucket).toBe('mine.firebasestorage.app');
    expect(out.measurementId).toBeUndefined();
  });
});

describe('hasMixedProject', () => {
  it('is false for the shipped project or no env', () => {
    expect(hasMixedProject({}, shipped)).toBe(false);
    expect(hasMixedProject({ projectId: 'shipped' }, shipped)).toBe(false);
  });

  it('flags a new project id whose keys are missing', () => {
    expect(hasMixedProject({ projectId: 'mine' }, shipped)).toBe(true);
    expect(hasMixedProject({ projectId: 'mine', apiKey: 'k', appId: 'a' }, shipped)).toBe(true);
  });

  it('is false once the new project has its own keys', () => {
    expect(hasMixedProject({ projectId: 'mine', apiKey: 'k', appId: 'a', messagingSenderId: 's' }, shipped)).toBe(false);
  });
});

describe('resolveEmulatorHost', () => {
  it('defaults to 127.0.0.1', () => {
    expect(resolveEmulatorHost(undefined)).toBe('127.0.0.1');
    expect(resolveEmulatorHost('  ')).toBe('127.0.0.1');
  });
  it('accepts a LAN IP or host name', () => {
    expect(resolveEmulatorHost('192.168.1.20')).toBe('192.168.1.20');
    expect(resolveEmulatorHost('10.0.2.2')).toBe('10.0.2.2');
    expect(resolveEmulatorHost('my-laptop.local')).toBe('my-laptop.local');
  });
  it('ignores values with a scheme, port or path', () => {
    expect(resolveEmulatorHost('http://192.168.1.20')).toBe('127.0.0.1');
    expect(resolveEmulatorHost('192.168.1.20:8080')).toBe('127.0.0.1');
  });
});
