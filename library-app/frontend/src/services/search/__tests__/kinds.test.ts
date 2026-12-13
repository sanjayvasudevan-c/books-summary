import fs from 'fs';
import path from 'path';
import { getSearchKinds, groupByKind, registerSearchKind, resetSearchKinds, SearchDoc, SearchKind } from '../kinds';
import { registerLaneKinds } from '../kinds/index';

const dummy: SearchKind = { kind: 'dummy', label: 'Dummy', order: 99, open: (d) => ({ route: 'dummy', params: { id: d.id } }) };
const doc = (kind: string, id: string): SearchDoc => ({ kind, id, title: id, text: 't', topics: [] });

beforeEach(() => resetSearchKinds());

describe('search kind registry', () => {
  it('registers, sorts by order then kind, and opens a result', () => {
    registerSearchKind(dummy);
    registerSearchKind({ ...dummy, kind: 'alpha', order: 5 });
    expect(getSearchKinds().map((k) => k.kind)).toEqual(['alpha', 'dummy']);
    expect(dummy.open(doc('dummy', 'x1'))).toEqual({ route: 'dummy', params: { id: 'x1' } });
  });
  it('a duplicate kind throws', () => {
    registerSearchKind(dummy);
    expect(() => registerSearchKind(dummy)).toThrow(/already registered/);
  });
  it('an invalid kind id throws', () => {
    expect(() => registerSearchKind({ ...dummy, kind: 'Bad Kind' })).toThrow(/invalid/);
  });
  it('groupByKind drops unknown kinds and empty groups', () => {
    registerSearchKind(dummy);
    registerSearchKind({ ...dummy, kind: 'empty', order: 1 });
    const g = groupByKind([doc('dummy', 'a'), doc('dummy', 'b'), doc('ghost', 'c')]);
    expect(g).toHaveLength(1);
    expect(g[0].docs.map((d) => d.id)).toEqual(['a', 'b']);
  });
  it('lane kinds register once, and registering twice is safe', () => {
    registerLaneKinds();
    registerLaneKinds();
    const ids = getSearchKinds().map((k) => k.kind);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('lane files do not import each other', () => {
    for (const v of [6, 7, 8, 9]) {
      const s = fs.readFileSync(path.join(__dirname, '..', 'kinds', `v${v}.ts`), 'utf8');
      expect(s).not.toMatch(/from '\.\/v\d/);
    }
  });
});

describe('lane V6 kinds', () => {
  it('post and weekly open the right screens', () => {
    const { KINDS_V6 } = require('../kinds/v6');
    const [post, weekly] = KINDS_V6;
    const d = (id: string, parent?: string): SearchDoc => ({ kind: 'x', id, title: 't', text: 't', topics: [], parent });
    expect(post.open(d('article:a1#2'))).toEqual({ route: 'article', params: { id: 'a1' } });
    expect(post.open(d('podcast:p1'))).toEqual({ route: 'episode', params: { id: 'p1' } });
    expect(post.open(d('event:e1'))).toEqual({ route: 'events', params: { id: 'e1' } });
    expect(weekly.open(d('2026-W50#3', '2026-W50'))).toEqual({ route: 'techweekly', params: { week: '2026-W50' } });
    expect(KINDS_V6.map((k: SearchKind) => k.kind)).toEqual(['post', 'weekly']);
  });
});
