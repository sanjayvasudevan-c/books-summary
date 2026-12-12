// Collision-safe ids for requests and loans. Replaces `Date.now().toString().slice(-6)`, which
// collided for anything created within the same millisecond window (and wrapped every ~11 days).
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const LENGTH = 10;

function randomBytes(n: number): Uint8Array {
  const out = new Uint8Array(n);
  const c = (globalThis as any).crypto;
  if (c && typeof c.getRandomValues === 'function') {
    c.getRandomValues(out);
  } else {
    for (let i = 0; i < n; i++) out[i] = Math.floor(Math.random() * 256);
  }
  return out;
}

export function newId(prefix: 'REQ' | 'LOAN'): string {
  const bytes = randomBytes(LENGTH);
  let s = '';
  for (let i = 0; i < LENGTH; i++) s += ALPHABET[bytes[i] % ALPHABET.length];
  return `${prefix}-${s}`;
}
