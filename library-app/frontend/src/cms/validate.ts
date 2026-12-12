import { ContentSpec, FieldSpec, Issue, IssueCode, ValidationCtx } from './types';

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const HTTPS = /^https:\/\/[^\s/?#]+(?:[/?#]\S*)?$/i;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const ISOWEEK = /^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/;
const ISO = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?$/;

const chars = (s: string) => Array.from(s).length;

export const isHttps = (s: string) => HTTPS.test(s);
export const isSlug = (s: string) => SLUG.test(s);

/** Epoch milliseconds of an ISO-8601 date or date-time (no zone means UTC), or null when invalid. */
export function parseIso(s: string): number | null {
  const m = ISO.exec(s);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const hh = m[4] === undefined ? 0 : Number(m[4]);
  const mi = m[5] === undefined ? 0 : Number(m[5]);
  const ss = m[6] === undefined ? 0 : Number(m[6]);
  if (mo < 1 || mo > 12 || d < 1 || hh > 23 || mi > 59 || ss > 59) return null;
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const dim = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1];
  if (d > dim) return null;
  let offset = 0;
  const z = m[7];
  if (z && z !== 'Z') {
    const oh = Number(z.slice(1, 3));
    const om = Number(z.slice(4, 6));
    if (oh > 23 || om > 59) return null;
    offset = (z[0] === '-' ? -1 : 1) * (oh * 60 + om);
  }
  return Date.UTC(y, mo - 1, d, hh, mi, ss) - offset * 60000;
}

const isPlainObject = (v: unknown): v is Record<string, any> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const LISTY = new Set(['list', 'tags', 'topicRefs', 'titleRefs']);

function checkRef(f: FieldSpec, v: string, path: string, ctx: ValidationCtx, out: Issue[]) {
  const set = f.refKind === 'club' ? ctx.clubIds : f.refKind === 'title' ? ctx.titleIds
    : f.refKind === 'topic' ? ctx.topicSlugs : f.refKind === 'post' ? ctx.postIds : null;
  if (set && !set.has(v)) out.push({ field: path, code: 'bad_ref' });
}

function pushStr(f: FieldSpec, v: unknown, path: string, ctx: ValidationCtx, out: Issue[]) {
  if (typeof v !== 'string') return void out.push({ field: path, code: 'bad_type' });
  if (f.max !== undefined && chars(v) > f.max) out.push({ field: path, code: 'too_long' });
  if (f.pattern === 'slug' && !SLUG.test(v)) out.push({ field: path, code: 'bad_slug' });
  if (f.pattern === 'https' && !HTTPS.test(v)) out.push({ field: path, code: 'bad_url' });
  if (f.pattern === 'hhmm' && !HHMM.test(v)) out.push({ field: path, code: 'bad_date' });
  if (f.pattern === 'isoweek' && !ISOWEEK.test(v)) out.push({ field: path, code: 'bad_date' });
  if (f.pattern === 'iso' && parseIso(v) === null) out.push({ field: path, code: 'bad_date' });
  if (f.refKind) checkRef(f, v, path, ctx, out);
}

function validateField(f: FieldSpec, v: unknown, path: string, ctx: ValidationCtx, out: Issue[]) {
  if (LISTY.has(f.kind)) {
    if (v !== undefined && v !== null && !Array.isArray(v)) return void out.push({ field: path, code: 'bad_type' });
    const arr: unknown[] = Array.isArray(v) ? v : [];
    const min = f.minItems ?? 0;
    if (min > 0 && arr.length < min) out.push({ field: path, code: 'too_few' });
    else if (f.required && arr.length === 0) out.push({ field: path, code: 'required' });
    if (f.maxItems !== undefined && arr.length > f.maxItems) out.push({ field: path, code: 'too_many' });
    if (f.kind === 'list') {
      const of = f.of ?? [];
      arr.forEach((item, i) => {
        const p = `${path}.${i}`;
        if (of.length === 1 && of[0].key === '') return validateField({ ...of[0], required: of[0].required ?? true }, item, p, ctx, out);
        if (!isPlainObject(item)) return void out.push({ field: p, code: 'bad_type' });
        for (const sub of of) {
          if (sub.showIf && item[sub.showIf.key] !== sub.showIf.equals) continue;
          validateField(sub, item[sub.key], `${p}.${sub.key}`, ctx, out);
        }
      });
      return;
    }
    const seen = new Set<string>();
    arr.forEach((item, i) => {
      const p = `${path}.${i}`;
      if (typeof item !== 'string') return void out.push({ field: p, code: 'bad_type' });
      if (f.kind === 'tags') {
        if (chars(item) > (f.max ?? 40)) out.push({ field: p, code: 'too_long' });
      } else if (f.kind === 'topicRefs') {
        if (!SLUG.test(item)) out.push({ field: p, code: 'bad_slug' });
        else if (ctx.topicSlugs && !ctx.topicSlugs.has(item)) out.push({ field: p, code: 'bad_ref' });
      } else if (ctx.titleIds && !ctx.titleIds.has(item)) {
        out.push({ field: p, code: 'bad_ref' });
      }
      if (seen.has(item)) out.push({ field: p, code: 'duplicate' });
      seen.add(item);
    });
    return;
  }

  if (v === undefined || v === null || v === '') {
    if (f.required) out.push({ field: path, code: 'required' });
    return;
  }
  switch (f.kind) {
    case 'text':
    case 'longtext':
    case 'markdown':
      return pushStr(f, v, path, ctx, out);
    case 'url':
    case 'image':
    case 'audio':
      return pushStr({ ...f, pattern: 'https' }, v, path, ctx, out);
    case 'date':
      return pushStr({ ...f, pattern: 'iso' }, v, path, ctx, out);
    case 'select':
      if (typeof v !== 'string' || !(f.options ?? []).includes(v)) out.push({ field: path, code: 'bad_option' });
      return;
    case 'number':
      if (typeof v !== 'number' || !Number.isFinite(v)) return void out.push({ field: path, code: 'bad_number' });
      if ((f.min !== undefined && v < f.min) || (f.max !== undefined && v > f.max)) out.push({ field: path, code: 'out_of_range' });
      return;
    case 'bool':
      if (typeof v !== 'boolean') out.push({ field: path, code: 'bad_type' });
      return;
  }
}

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function sortIssues(issues: Issue[]): Issue[] {
  const seen = new Set<string>();
  const uniq = issues.filter((i) => {
    const k = `${i.field}\u0000${i.code}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return uniq.sort((a, b) => cmp(a.field, b.field) || cmp(a.code, b.code));
}

/** Validates a document against its field spec. Missing sets in ctx skip that existence check. */
export function validate(spec: ContentSpec, value: unknown, ctx: ValidationCtx = {}): Issue[] {
  if (!isPlainObject(value)) return [{ field: '', code: 'bad_type' }];
  const out: Issue[] = [];
  let fields = spec.fields;
  if (spec.variantKey && spec.variants) {
    const v = value[spec.variantKey];
    if (typeof v === 'string' && spec.variants[v]) fields = [...fields, ...spec.variants[v]];
  }
  for (const f of fields) {
    if (f.showIf && value[f.showIf.key] !== f.showIf.equals) continue;
    validateField(f, value[f.key], f.key, ctx, out);
  }
  if (spec.extra) out.push(...spec.extra(value, ctx));
  return sortIssues(out);
}

const SHAPE_KEYS = ['key', 'kind', 'required', 'max', 'min', 'options', 'minItems', 'maxItems', 'pattern', 'refKind', 'showIf'] as const;

function shapeOf(f: FieldSpec): Record<string, unknown> {
  const o: Record<string, unknown> = {};
  for (const k of SHAPE_KEYS) if (f[k] !== undefined && !(k === 'required' && f[k] === false)) o[k] = f[k];
  if (f.of) o.of = f.of.map(shapeOf);
  return o;
}

/** JSON-stable description of every spec; compared against seed/fixtures/cms-spec-shape.json. */
export function describeSpec(spec: ContentSpec): Record<string, unknown> {
  const o: Record<string, unknown> = {
    collection: spec.collection,
    naturalKey: spec.naturalKey,
    fields: spec.fields.map(shapeOf)
  };
  if (spec.variantKey) o.variantKey = spec.variantKey;
  if (spec.variants) {
    o.variants = Object.fromEntries(Object.entries(spec.variants).map(([k, fs]) => [k, fs.map(shapeOf)]));
  }
  return o;
}

export const issuesByField = (issues: Issue[]): Record<string, IssueCode[]> => {
  const m: Record<string, IssueCode[]> = {};
  for (const i of issues) (m[i.field] ||= []).push(i.code);
  return m;
};
