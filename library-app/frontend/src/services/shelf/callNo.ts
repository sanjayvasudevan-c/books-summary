/** Call-number key, natural DDC order and numeric value (parity with backend/app/shelf/callno.py). */
export type CallKey = [number, string, string];

const KEY = /^(\d{1,3})(?:\.(\d+))?(?:\s+(.*))?$/;

export function normalizeCallNo(raw: unknown): { clean: string | null; valid: boolean } {
  if (raw === null || raw === undefined) return { clean: null, valid: false };
  const clean = String(raw).replace(/\s+/g, ' ').trim().toUpperCase();
  if (!clean || clean === '0') return { clean: null, valid: false };
  return { clean, valid: /^\d{1,3}(\.\d+)?(\s.*)?$/.test(clean) };
}

export function callKey(clean?: string | null): CallKey | null {
  if (!clean) return null;
  const m = KEY.exec(clean.trim());
  if (!m) return null;
  return [parseInt(m[1], 10), (m[2] || '').replace(/0+$/, ''), (m[3] || '').toUpperCase()];
}

export function callNumber(clean?: string | null): number | null {
  const k = callKey(clean);
  return k ? parseFloat(`${k[0]}.${k[1] || '0'}`) : null;
}

const cmp = (a: string | number, b: string | number) => (a < b ? -1 : a > b ? 1 : 0);

export function compareCall(a: string, b: string): number {
  const ka = callKey(a);
  const kb = callKey(b);
  if (!ka && !kb) return cmp(a, b);
  if (!ka) return 1;
  if (!kb) return -1;
  return cmp(ka[0], kb[0]) || cmp(ka[1], kb[1]) || cmp(ka[2], kb[2]);
}
