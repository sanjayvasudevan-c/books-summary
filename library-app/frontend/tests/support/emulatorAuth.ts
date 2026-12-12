import http from 'http';
import { signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { auth } from '../../src/config/firebase';

export const TEST_PASSWORD = 'pw-123456';

// jest-expo stubs global fetch, so talk to the Auth emulator with node:http.
function post(path: string, body: unknown, headers: Record<string, string> = {}): Promise<any> {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body);
    const req = http.request(
      {
        host: '127.0.0.1',
        port: 9099,
        method: 'POST',
        path,
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data), ...headers }
      },
      (res) => {
        let buf = '';
        res.on('data', (c) => (buf += c));
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, json: JSON.parse(buf || '{}') });
          } catch (e) {
            reject(e);
          }
        });
      }
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

export interface CreateUserOpts {
  role?: 'admin' | 'editor' | 'club_owner';
  clubId?: string;
  emailVerified?: boolean;
}

/** Creates (or reuses) an Auth-emulator user with the given claim and verification state. */
export async function createUser(email: string, opts: CreateUserOpts = {}): Promise<{ uid: string }> {
  const key = '?key=fake';
  let res = await post(`/identitytoolkit.googleapis.com/v1/accounts:signUp${key}`, {
    email,
    password: TEST_PASSWORD,
    returnSecureToken: true
  });
  if (res.status !== 200) {
    res = await post(`/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword${key}`, {
      email,
      password: TEST_PASSWORD,
      returnSecureToken: true
    });
  }
  const uid: string = res.json.localId;
  if (!uid) throw new Error(`createUser failed: ${JSON.stringify(res.json)}`);
  const upd = await post(
    '/identitytoolkit.googleapis.com/v1/projects/demo-library/accounts:update',
    {
      localId: uid,
      emailVerified: opts.emailVerified !== false,
      customAttributes: JSON.stringify(opts.role ? { role: opts.role, ...(opts.clubId ? { clubId: opts.clubId } : {}) } : {})
    },
    { Authorization: 'Bearer owner' }
  );
  if (upd.status !== 200) throw new Error(`accounts:update failed: ${JSON.stringify(upd.json)}`);
  return { uid };
}

/** Signs the app's Firebase Auth instance in as the user and refreshes the token so claims apply. */
export async function signInAs(email: string): Promise<{ uid: string }> {
  const cred = await signInWithEmailAndPassword(auth, email, TEST_PASSWORD);
  await cred.user.getIdToken(true);
  return { uid: cred.user.uid };
}

export async function signOutAll(): Promise<void> {
  await signOut(auth);
}

// ---- Privileged Firestore access (rules bypassed via "Bearer owner"), independent of the signed-in user ----
function fsRequest(method: string, path: string, body?: unknown): Promise<{ status: number; json: any }> {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? undefined : JSON.stringify(body);
    const req = http.request(
      {
        host: '127.0.0.1',
        port: 8080,
        method,
        path: `/v1/projects/demo-library/databases/(default)/documents${path}`,
        headers: {
          Authorization: 'Bearer owner',
          'Content-Type': 'application/json',
          ...(data ? { 'Content-Length': Buffer.byteLength(data) } : {})
        }
      },
      (res) => {
        let buf = '';
        res.on('data', (c) => (buf += c));
        res.on('end', () => resolve({ status: res.statusCode || 0, json: buf ? JSON.parse(buf) : {} }));
      }
    );
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

function encode(v: any): any {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'string') return { stringValue: v };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(encode) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, encode(x)])) } };
}
function decode(v: any): any {
  if ('nullValue' in v) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(decode);
  if ('mapValue' in v) return Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, decode(x)]));
  return undefined;
}
const docPath = (col: string, id: string) => `/${col}/${encodeURIComponent(id)}`;

export async function adminSet(col: string, id: string, data: Record<string, unknown>, merge = false): Promise<void> {
  const mask = merge ? '?' + Object.keys(data).map((k) => `updateMask.fieldPaths=${encodeURIComponent(k)}`).join('&') : '';
  const r = await fsRequest('PATCH', docPath(col, id) + mask, {
    fields: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, encode(v)]))
  });
  if (r.status >= 300) throw new Error(`adminSet failed: ${JSON.stringify(r.json)}`);
}

export async function adminGet(col: string, id: string): Promise<any> {
  const r = await fsRequest('GET', docPath(col, id));
  if (r.status === 404) return undefined;
  if (r.status >= 300) throw new Error(`adminGet failed: ${JSON.stringify(r.json)}`);
  return decode({ mapValue: { fields: r.json.fields || {} } });
}

export async function adminCount(col: string): Promise<number> {
  let n = 0;
  let token = '';
  do {
    const r = await fsRequest('GET', `/${col}?pageSize=300${token ? `&pageToken=${token}` : ''}`);
    n += (r.json.documents || []).length;
    token = r.json.nextPageToken || '';
  } while (token);
  return n;
}

/** Wipes every Firestore document in the emulator (project demo-library). */
export function clearFirestore(): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port: 8080, method: 'DELETE', path: '/emulator/v1/projects/demo-library/databases/(default)/documents' },
      (res) => {
        res.resume();
        res.on('end', () => (res.statusCode && res.statusCode < 300 ? resolve() : reject(new Error(`clear failed ${res.statusCode}`))));
      }
    );
    req.on('error', reject);
    req.end();
  });
}
