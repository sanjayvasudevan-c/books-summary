import { ContentSpec } from '../types';
import { isHttps, parseIso, validate } from '../validate';

const spec = (fields: any[], extra: Partial<ContentSpec> = {}): ContentSpec =>
  ({ type: 'club', label: 'x', collection: 'x', titleKey: 'a', naturalKey: 'a', fields, ...extra } as ContentSpec);
const f = (o: any) => ({ key: 'a', label: 'A', ...o });

describe('validate field kinds', () => {
  it('required, empty string and null count as missing', () => {
    const s = spec([f({ kind: 'text', required: true })]);
    for (const v of [undefined, null, '']) expect(validate(s, { a: v })).toEqual([{ field: 'a', code: 'required' }]);
    expect(validate(s, { a: 'x' })).toEqual([]);
  });
  it('max boundary counts characters, not UTF-16 units', () => {
    const s = spec([f({ kind: 'text', max: 3 })]);
    expect(validate(s, { a: '😀😀😀' })).toEqual([]);
    expect(validate(s, { a: '😀😀😀😀' })).toEqual([{ field: 'a', code: 'too_long' }]);
  });
  it('non-string and non-object values', () => {
    expect(validate(spec([f({ kind: 'text' })]), { a: 5 })).toEqual([{ field: 'a', code: 'bad_type' }]);
    for (const v of [null, [], 'x', 3]) expect(validate(spec([]), v)).toEqual([{ field: '', code: 'bad_type' }]);
  });
  it('https urls', () => {
    expect(isHttps('https://a.b/c?d#e')).toBe(true);
    expect(isHttps('HTTPS://A.B')).toBe(true);
    for (const u of ['http://a.b', 'https://', 'https:// a.b', 'ftp://a.b', 'a.b']) expect(isHttps(u)).toBe(false);
  });
  it('select, number range, bool', () => {
    const s = spec([f({ kind: 'select', options: ['x', 'y'] }), { key: 'n', label: 'n', kind: 'number', min: 1, max: 3 }, { key: 'b', label: 'b', kind: 'bool' }]);
    expect(validate(s, { a: 'z', n: 4, b: 'no' })).toEqual([
      { field: 'a', code: 'bad_option' }, { field: 'b', code: 'bad_type' }, { field: 'n', code: 'out_of_range' }
    ]);
    expect(validate(s, { n: '2' })).toEqual([{ field: 'n', code: 'bad_number' }]);
    expect(validate(s, { n: 1, a: 'x', b: false })).toEqual([]);
  });
  it('tags: duplicate and too long items', () => {
    const s = spec([f({ kind: 'tags', maxItems: 2 })]);
    expect(validate(s, { a: ['x', 'x', 'y'] })).toEqual([{ field: 'a', code: 'too_many' }, { field: 'a.1', code: 'duplicate' }]);
    expect(validate(s, { a: ['x'.repeat(41)] })).toEqual([{ field: 'a.0', code: 'too_long' }]);
    expect(validate(s, { a: 'x' })).toEqual([{ field: 'a', code: 'bad_type' }]);
  });
  it('minItems gives too_few for missing and empty lists; required alone gives required', () => {
    expect(validate(spec([f({ kind: 'topicRefs', minItems: 1 })]), {})).toEqual([{ field: 'a', code: 'too_few' }]);
    expect(validate(spec([f({ kind: 'tags', required: true })]), { a: [] })).toEqual([{ field: 'a', code: 'required' }]);
  });
  it('lists recurse with dotted numeric paths and plain-value items', () => {
    const s = spec([
      f({ kind: 'list', minItems: 1, of: [{ key: 'u', label: 'u', kind: 'url', required: true }] }),
      { key: 'p', label: 'p', kind: 'list', of: [{ key: '', label: 'item', kind: 'text', max: 2 }] }
    ]);
    expect(validate(s, { a: [{ u: 'https://x.y' }, { u: 'x' }, 7], p: ['ab', 'abc', ''] })).toEqual([
      { field: 'a.1.u', code: 'bad_url' }, { field: 'a.2', code: 'bad_type' },
      { field: 'p.1', code: 'too_long' }, { field: 'p.2', code: 'required' }
    ]);
  });
  it('variants add fields by the variant value; unknown variant is bad_option', () => {
    const s = spec([f({ key: 't', kind: 'select', required: true, options: ['one', 'two'] })], {
      variantKey: 't', variants: { one: [f({ key: 'x', kind: 'text', required: true })], two: [] }
    });
    expect(validate(s, { t: 'one' })).toEqual([{ field: 'x', code: 'required' }]);
    expect(validate(s, { t: 'two' })).toEqual([]);
    expect(validate(s, { t: 'zzz' })).toEqual([{ field: 't', code: 'bad_option' }]);
  });
  it('showIf hides a field', () => {
    const s = spec([f({ key: 'k', kind: 'select', options: ['a', 'b'] }), f({ key: 'x', kind: 'text', required: true, showIf: { key: 'k', equals: 'a' } })]);
    expect(validate(s, { k: 'b' })).toEqual([]);
    expect(validate(s, { k: 'a' })).toEqual([{ field: 'x', code: 'required' }]);
  });
  it('null ctx sets skip reference checks, given sets enforce them; unknown keys ignored', () => {
    const s = spec([f({ kind: 'titleRefs' })]);
    expect(validate(s, { a: ['T9'], zzz: 1 })).toEqual([]);
    expect(validate(s, { a: ['T9'] }, { titleIds: new Set(['T1']) })).toEqual([{ field: 'a.0', code: 'bad_ref' }]);
  });
  it('iso dates', () => {
    expect(parseIso('2026-12-12')).toBe(Date.UTC(2026, 11, 12));
    expect(parseIso('2026-12-12T10:00:00+05:30')).toBe(Date.UTC(2026, 11, 12, 4, 30));
    expect(parseIso('2024-02-29')).not.toBeNull();
    for (const d of ['2026-02-30', '2026-13-01', '2026-12-12T25:00', '12/12/2026', '2026-12-12T10:00+24:00']) expect(parseIso(d)).toBeNull();
  });
});
