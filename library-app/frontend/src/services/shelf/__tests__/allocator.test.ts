import { NoFreeSpaceError, suggest } from '../allocator';
import { slotKey } from '../slots';
import { baseRules, fullShelf, mkCtx, mkInput, S } from './fixtures';

const key = (r: { best: { slot: any } }) => slotKey(r.best.slot);

describe('R1 copy memory', () => {
  it('R1 returns the copy to its last confirmed slot with the dated reason', () => {
    const r = suggest(mkInput({ currentLoc: { ...S('A', 2, 2), confirmedAt: '2026-11-12T10:00:00Z' } }), mkCtx());
    expect(key(r)).toBe('A:B2:R2');
    expect(r.best.rule).toBe('R1');
    expect(r.best.reason).toBe('This copy was last shelved here (12 Nov)');
    expect(r.reasons[0]).toBe(r.best.reason);
  });
  it('R1 ignores currentLoc outside geometry', () => {
    const r = suggest(mkInput({ currentLoc: S('A', 9, 1) }), mkCtx());
    expect(r.best.rule).not.toBe('R1');
  });
});

describe('R2 siblings', () => {
  it('R2 uses the mode slot of sibling copies (current minus own slot) and counts them in the reason', () => {
    const memory = { counts: {}, current: { 'A:B1:R1': 1, 'A:B2:R2': 5 } };
    const r = suggest(mkInput({ currentLoc: S('A', 2, 2) }), mkCtx({ titleMemory: memory }));
    expect(key(r)).toBe('A:B2:R2');
    expect(r.best.score).toBe(105);
    expect(r.reasons[1]).toBe('4 other copies of this title are here');
    const noOwn = suggest(mkInput(), mkCtx({ titleMemory: memory }));
    expect(noOwn.best.reason).toBe('5 other copies of this title are here');
  });
  it('R2 singular reason for one sibling', () => {
    const r = suggest(mkInput(), mkCtx({ titleMemory: { counts: {}, current: { 'A:B3:R1': 1 } } }));
    expect(r.best.rule).toBe('R2');
    expect(r.best.reason).toBe('1 other copy of this title is here');
  });
  it('R2 mode ties pick the lower slot', () => {
    const r = suggest(mkInput(), mkCtx({ titleMemory: { counts: {}, current: { 'A:B2:R1': 2, 'A:B1:R3': 2 } } }));
    expect(key(r)).toBe('A:B1:R3');
  });
});

describe('R3 title memory', () => {
  it('R3 prefers locMemory.home, else the top count', () => {
    const withHome = suggest(mkInput(), mkCtx({ titleMemory: { home: S('A', 3, 1), counts: { 'A:B3:R1': 7, 'A:B1:R1': 9 }, current: {} } }));
    expect(key(withHome)).toBe('A:B3:R1');
    expect(withHome.best.reason).toBe('This title is usually kept here (7 placements)');
    const noHome = suggest(mkInput(), mkCtx({ titleMemory: { counts: { 'A:B3:R1': 1, 'A:B1:R2': 4 }, current: {} } }));
    expect(key(noHome)).toBe('A:B1:R2');
    expect(noHome.best.reason).toBe('This title is usually kept here (4 placements)');
  });
  it('R3 ignores titleMemory with no placements', () => {
    const r = suggest(mkInput(), mkCtx({ titleMemory: { counts: {}, current: {} } }));
    expect(['R7', 'R8']).toContain(r.best.rule);
  });
});

describe('priority and scoring', () => {
  const memory = { home: S('A', 3, 3), counts: { 'A:B3:R3': 2 }, current: { 'A:B2:R1': 3 } };
  it('priority: R1 beats R2 beats R3 when each points to a different slot', () => {
    const ctx = mkCtx({ titleMemory: memory });
    expect(suggest(mkInput({ currentLoc: S('A', 1, 1) }), ctx).best.rule).toBe('R1');
    expect(suggest(mkInput(), ctx).best.rule).toBe('R2');
    expect(suggest(mkInput(), mkCtx({ titleMemory: { ...memory, current: {} } })).best.rule).toBe('R3');
  });
  it('agreement bonus: R2 and R3 on the same slot score base+5 and list both reasons', () => {
    const r = suggest(mkInput(), mkCtx({ titleMemory: { home: S('A', 2, 2), counts: { 'A:B2:R2': 3 }, current: { 'A:B2:R2': 2 } } }));
    expect(r.best.rule).toBe('R2');
    expect(r.best.score).toBe(95);
    expect(r.reasons).toHaveLength(2);
    expect(r.reasons[1]).toBe('This title is usually kept here (3 placements)');
  });
  it('nearFull penalty -15 applies above nearFull fill', () => {
    const ctx = mkCtx({
      rules: baseRules({ nearFull: 0.8 }),
      shelvesOpts: { cap: 10, used: { 'A:B3:R1': 9 } },
      titleMemory: { home: S('A', 3, 1), counts: { 'A:B3:R1': 2 }, current: {} }
    });
    expect(suggest(mkInput(), ctx).best.score).toBe(65);
  });
  it('tie-break: equal-score fallbacks pick lower shelf order, then bay, then row', () => {
    const r = suggest(mkInput(), mkCtx());
    expect(r.best.rule).toBe('R8');
    expect([r.best, ...r.alternatives].map((c) => slotKey(c.slot))).toEqual(['A:B1:R1', 'A:B1:R2', 'A:B1:R3']);
  });
});

describe('hard limits', () => {
  const home = { home: S('A', 1, 1), counts: { 'A:B1:R1': 2 }, current: {} };
  it('full slot is never best: replaced by nearest free row in same bay with "(original row full)"', () => {
    const r = suggest(mkInput(), mkCtx({ titleMemory: home, shelvesOpts: { used: { 'A:B1:R1': 4 } } }));
    expect(key(r)).toBe('A:B1:R2');
    expect(r.best.rule).toBe('R3');
    expect(r.best.reason).toBe('This title is usually kept here (2 placements) (original row full)');
  });
  it('full bay falls to the adjacent bay', () => {
    const used = { 'A:B1:R1': 4, 'A:B1:R2': 4, 'A:B1:R3': 4 };
    expect(key(suggest(mkInput(), mkCtx({ titleMemory: home, shelvesOpts: { used } })))).toBe('A:B2:R1');
  });
  it('reference copy ref_shelf: all candidates land in the reference shelf', () => {
    const r = suggest(mkInput({ resourceType: 'reference' }), mkCtx({ titleMemory: home }));
    expect([r.best, ...r.alternatives].every((c) => c.slot.shelfId === 'B')).toBe(true);
    expect(r.best.rule).toBe('R3');
  });
  it('reference copy top_row_same_bay: referenceRow of the bay, else the reference shelf when that row is full', () => {
    const ctx = (used = {}) => mkCtx({ rules: baseRules({ referencePolicy: 'top_row_same_bay' }), titleMemory: { home: S('A', 2, 3), counts: { 'A:B2:R3': 1 }, current: {} }, shelvesOpts: { used } });
    expect(key(suggest(mkInput({ resourceType: 'reference' }), ctx()))).toBe('A:B2:R1');
    expect(suggest(mkInput({ resourceType: 'reference' }), ctx({ 'A:B2:R1': 4 })).best.slot.shelfId).toBe('B');
  });
  it('reference copy with full reference area throws NoFreeSpaceError, never an issuable shelf', () => {
    expect(() => suggest(mkInput({ resourceType: 'reference' }), mkCtx({ shelvesOpts: { used: fullShelf('B') } }))).toThrow(NoFreeSpaceError);
  });
  it('whole library full throws NoFreeSpaceError', () => {
    expect(() => suggest(mkInput(), mkCtx({ shelvesOpts: { used: { ...fullShelf('A'), ...fullShelf('B') } } }))).toThrow(NoFreeSpaceError);
  });
});

describe('output shape', () => {
  it('returns best plus two alternatives on distinct slots', () => {
    const r = suggest(mkInput(), mkCtx({ titleMemory: { home: S('A', 2, 2), counts: { 'A:B2:R2': 1 }, current: { 'A:B3:R1': 1 } } }));
    const keys = [r.best, ...r.alternatives].map((c) => slotKey(c.slot));
    expect(r.alternatives).toHaveLength(2);
    expect(new Set(keys).size).toBe(3);
  });
  it('deterministic: repeated calls and shuffled key order give identical JSON', () => {
    const a = mkCtx({ titleMemory: { counts: { 'A:B1:R1': 2, 'A:B2:R2': 2 }, current: { 'A:B3:R1': 1, 'A:B1:R3': 1 } } });
    const b = mkCtx({ titleMemory: { counts: { 'A:B2:R2': 2, 'A:B1:R1': 2 }, current: { 'A:B1:R3': 1, 'A:B3:R1': 1 } } });
    const first = JSON.stringify(suggest(mkInput(), a));
    for (let i = 0; i < 50; i++) expect(JSON.stringify(suggest(mkInput(), a))).toBe(first);
    expect(JSON.stringify(suggest(mkInput(), b))).toBe(first);
  });
  it('empty memory and unknown dept still returns nearest free space (R8)', () => {
    const r = suggest(mkInput({ titleId: undefined, primaryDept: 'ZZZ' }), mkCtx());
    expect(r.best.rule).toBe('R8');
    expect(r.best.reason).toBe('Nearest free space');
  });
});
