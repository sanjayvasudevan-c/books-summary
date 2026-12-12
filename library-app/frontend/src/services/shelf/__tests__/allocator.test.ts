import { NoFreeSpaceError, suggest } from '../allocator';
import { slotKey } from '../slots';
import { baseRules, fullShelf, mkCtx, mkInput, S } from './__fixtures__/shelfFixtures';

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

describe('R4 call-number range', () => {
  const range = [{ shelfId: 'A', bay: 3, from: '004', to: '005.99' }];
  const ctx = (extra: object = {}) => mkCtx({ rules: baseRules({ callRanges: range }), ...extra });
  it('R4 matches a call number inside a range and interpolates the row', () => {
    const at = (c: string) => suggest(mkInput({ callNoClean: c }), ctx());
    expect(key(at('004'))).toBe('A:B3:R1');
    expect(key(at('005.99'))).toBe('A:B3:R3');
    expect(key(at('004.995'))).toBe('A:B3:R2');
    expect(at('005.13').best.reason).toBe('Call no 005.13 is in range 004-005.99 (Bay 3)');
    expect(at('005.13').best.rule).toBe('R4');
  });
  it('R4 range edges are inclusive even with a cutter tail', () => {
    expect(suggest(mkInput({ callNoClean: '005.99 XYZ' }), ctx()).best.rule).toBe('R4');
    expect(suggest(mkInput({ callNoClean: '006' }), ctx()).best.rule).not.toBe('R4');
  });
  it('R4 narrowest range wins over a wide overlapping range', () => {
    const c = mkCtx({ rules: baseRules({ callRanges: [{ shelfId: 'A', bay: 1, from: '000', to: '999' }, { shelfId: 'A', bay: 2, from: '620', to: '621' }] }) });
    expect(slotKey(suggest(mkInput({ callNoClean: '620.5' }), c).best.slot).startsWith('A:B2')).toBe(true);
  });
  it('R4 ignores invalid or missing call numbers', () => {
    expect(suggest(mkInput({ callNoClean: 'QA76' }), ctx()).best.rule).not.toBe('R4');
    expect(suggest(mkInput({ callNoClean: null }), ctx()).best.rule).not.toBe('R4');
  });
});

describe('R5 neighbours', () => {
  const nb = (callNoClean: string, title: string, slot = S('A', 2, 2)) => ({ callNoClean, title, slot });
  it('R5 uses the nearest neighbours mode slot and names them', () => {
    const r = suggest(mkInput({ callNoClean: '005.13' }), mkCtx({ neighbours: [nb('005.14', 'Stroustrup'), nb('005.12', 'Kernighan'), nb('900', 'Far', S('A', 1, 1))] }));
    expect(r.best.rule).toBe('R5');
    expect(key(r)).toBe('A:B2:R2');
    expect(r.best.reason).toBe('Next to 005.12 Kernighan and 005.14 Stroustrup');
  });
  it('R5 single neighbour reason', () => {
    const r = suggest(mkInput({ callNoClean: '005.13' }), mkCtx({ neighbours: [nb('005.12', 'Kernighan')] }));
    expect(r.best.reason).toBe('Next to 005.12 Kernighan');
  });
  it('R5 nearest neighbour wins a tie between two different slots', () => {
    const r = suggest(mkInput({ callNoClean: '005.13' }), mkCtx({ neighbours: [nb('005.14', 'B', S('A', 3, 3)), nb('005.12', 'A', S('A', 1, 1))] }));
    expect(key(r)).toBe('A:B1:R1');
  });
  it('R5 skipped without neighbours or without call number', () => {
    expect(suggest(mkInput({ callNoClean: '005.13' }), mkCtx()).best.rule).not.toBe('R5');
    expect(suggest(mkInput(), mkCtx({ neighbours: [nb('005.12', 'K')] })).best.rule).not.toBe('R5');
  });
});

describe('R6 learned department', () => {
  const model = { CSE: { 'A:B2': 62, 'A:B1': 38 } };
  it('R6 picks the top bay of the department with the freest row and reports the share', () => {
    const r = suggest(mkInput({ primaryDept: 'CSE' }), mkCtx({ deptModel: model, shelvesOpts: { used: { 'A:B2:R1': 3, 'A:B2:R2': 1 } }, rules: baseRules({ deptDefault: {} }) }));
    expect(r.best.rule).toBe('R6');
    expect(key(r)).toBe('A:B2:R3');
    expect(r.best.reason).toBe('62% of CSE books here were placed in Bay 2');
    expect(r.best.score).toBeCloseTo(31, 5);
  });
  it('R6 is case-insensitive on the department and skipped with an empty model', () => {
    expect(suggest(mkInput({ primaryDept: 'cse' }), mkCtx({ deptModel: model, rules: baseRules({ deptDefault: {} }) })).best.rule).toBe('R6');
    expect(suggest(mkInput({ primaryDept: 'CSE' }), mkCtx({ deptModel: { CSE: {} } })).best.rule).not.toBe('R6');
  });
});

describe('R7 department default', () => {
  it('R7 default section first free bay', () => {
    const r = suggest(mkInput({ primaryDept: 'CSE' }), mkCtx());
    expect(r.best.rule).toBe('R7');
    expect(key(r)).toBe('A:B1:R1');
    expect(r.best.reason).toBe('Default section for CSE');
  });
  it('R7 uses hintShelfId for an unknown department (add-book category)', () => {
    const r = suggest(mkInput({ primaryDept: undefined, hintShelfId: 'B' }), mkCtx());
    expect(r.best.rule).toBe('R7');
    expect(r.best.slot.shelfId).toBe('B');
    expect(r.best.reason).toBe('Default section for Shelf B');
  });
  it('R7 skips a full default bay to the next bay with free space', () => {
    const used = { 'A:B1:R1': 4, 'A:B1:R2': 4, 'A:B1:R3': 4 };
    expect(key(suggest(mkInput({ primaryDept: 'CSE' }), mkCtx({ shelvesOpts: { used } })))).toBe('A:B2:R1');
  });
});

describe('priority chain', () => {
  const full = () => ({
    input: mkInput({ callNoClean: '005.13', primaryDept: 'CSE', currentLoc: S('A', 1, 1) }),
    ctx: mkCtx({
      rules: baseRules({ callRanges: [{ shelfId: 'A', bay: 3, from: '004', to: '005.99' }], deptDefault: { CSE: ['B'] } }),
      titleMemory: { home: S('A', 2, 3), counts: { 'A:B2:R3': 2 }, current: { 'A:B1:R3': 3 } },
      neighbours: [{ callNoClean: '005.12', title: 'K', slot: S('A', 3, 1) }],
      deptModel: { CSE: { 'A:B2': 10 } }
    })
  });
  it.each([
    ['R1', (x: any) => x],
    ['R2', (x: any) => ({ ...x, input: { ...x.input, currentLoc: null } })],
    ['R3', (x: any) => ({ input: { ...x.input, currentLoc: null }, ctx: { ...x.ctx, titleMemory: { ...x.ctx.titleMemory, current: {} } } })],
    ['R4', (x: any) => ({ input: { ...x.input, currentLoc: null }, ctx: { ...x.ctx, titleMemory: null } })],
    ['R5', (x: any) => ({ input: { ...x.input, currentLoc: null }, ctx: { ...x.ctx, titleMemory: null, rules: { ...x.ctx.rules, callRanges: [] } } })],
    ['R6', (x: any) => ({ input: { ...x.input, currentLoc: null }, ctx: { ...x.ctx, titleMemory: null, rules: { ...x.ctx.rules, callRanges: [] }, neighbours: [] } })],
    ['R7', (x: any) => ({ input: { ...x.input, currentLoc: null }, ctx: { ...x.ctx, titleMemory: null, rules: { ...x.ctx.rules, callRanges: [] }, neighbours: [], deptModel: {} } })],
    ['R8', (x: any) => ({ input: { ...x.input, currentLoc: null, primaryDept: undefined }, ctx: { ...x.ctx, titleMemory: null, rules: { ...x.ctx.rules, callRanges: [] }, neighbours: [], deptModel: {} } })]
  ])('best rule is %s after removing the higher sources', (rule, strip) => {
    const { input, ctx } = strip(full());
    expect(suggest(input, ctx).best.rule).toBe(rule);
  });
});
