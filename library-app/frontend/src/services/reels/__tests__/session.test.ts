import { buildSession, hashString } from '../session';
import { ReelCardData } from '../types';

const card = (i: number, titleId: string | undefined, topic: string): ReelCardData => ({
  id: `c${i}`, type: 'fact', headline: `h${i}`, titleId, topics: [topic]
});
// 6 titles x 3 cards, topics repeat across titles
const POOL: ReelCardData[] = Array.from({ length: 18 }, (_, i) => card(i, `T${i % 6}`, `t${i % 4}`));

const noClash = (s: ReelCardData[]) =>
  s.every((c, i) => i === 0 || (c.titleId !== s[i - 1].titleId && !c.topics.some((t) => s[i - 1].topics.includes(t))));

describe('buildSession', () => {
  it('is deterministic for the same uid and date, and differs by uid or date', () => {
    const a = buildSession(POOL, { uid: 'u1', dateKey: '2026-12-12', size: 10 }).map((c) => c.id);
    expect(buildSession(POOL, { uid: 'u1', dateKey: '2026-12-12', size: 10 }).map((c) => c.id)).toEqual(a);
    expect(buildSession(POOL, { uid: 'u2', dateKey: '2026-12-12', size: 10 }).map((c) => c.id)).not.toEqual(a);
    expect(buildSession(POOL, { uid: 'u1', dateKey: '2026-12-13', size: 10 }).map((c) => c.id)).not.toEqual(a);
  });
  it('has the requested size without duplicates and no clash between neighbours', () => {
    for (const uid of ['a', 'b', 'c', 'd', 'e']) {
      const s = buildSession(POOL, { uid, dateKey: '2026-12-12', size: 10 });
      expect(s).toHaveLength(10);
      expect(new Set(s.map((c) => c.id)).size).toBe(10);
      expect(noClash(s)).toBe(true);
    }
  });
  it('returns fewer cards when the pool is small and never throws', () => {
    expect(buildSession([], { uid: 'u', dateKey: 'd', size: 10 })).toEqual([]);
    expect(buildSession(POOL.slice(0, 3), { uid: 'u', dateKey: 'd', size: 10 })).toHaveLength(3);
  });
  it('a single-title pool still yields a session (clash is only avoided when possible)', () => {
    const one = Array.from({ length: 5 }, (_, i) => card(i, 'T1', 'x'));
    expect(buildSession(one, { uid: 'u', dateKey: 'd', size: 10 })).toHaveLength(5);
  });
  it('prefers unseen cards but falls back to seen ones to fill the session', () => {
    const seen = POOL.slice(0, 15).map((c) => c.id);
    const s = buildSession(POOL, { uid: 'u', dateKey: 'd', size: 5, seen });
    expect(s.filter((c) => !seen.includes(c.id)).length).toBe(3);
    expect(s).toHaveLength(5);
  });
  it('hashString is stable', () => {
    expect(hashString('abc')).toBe(hashString('abc'));
    expect(hashString('abc')).not.toBe(hashString('abd'));
  });
});
