import { applyRangeSuggestion, confirmPlacement, dismissSuggestion, loadSetupSummary, ReferenceSlotError, StaleSuggestionError, SlotFullError, SlotOutsideGeometryError } from '../shelfRepository';
import { shelfSlotKey } from '../slots';
import { Suggestion } from '../types';
import { adminCount, adminGet, adminSet, clearFirestore, createUser, signInAs } from '../../../../tests/support/emulatorAuth';

const slotsOf = (bays: number, rows: number, cap: number, used: Record<string, number> = {}) => {
  const o: Record<string, { cap: number; used: number }> = {};
  for (let b = 1; b <= bays; b++) for (let r = 1; r <= rows; r++) o[shelfSlotKey(b, r)] = { cap, used: used[shelfSlotKey(b, r)] ?? 0 };
  return o;
};
const shelf = (id: string, order: number, used: Record<string, number> = {}, cap = 2) =>
  adminSet('shelves', id, { label: id, order, bays: 3, rows: 2, slotCapacity: cap, zoneDepts: [], slots: slotsOf(3, 2, cap, used) });
const copy = (acc: number, extra: Record<string, unknown> = {}) =>
  adminSet('books', `LIB1:ACC-${acc}`, { accNo: acc, titleId: 'T1', title: 'Algo', department: 'CSE', callNo: '005.1', status: 'on_shelf', resourceType: 'issuable', shelfId: 'SH-A', row: 1, loc: null, ...extra });
const A = (bay: number, row: number) => ({ shelfId: 'SH-A', bay, row });
const sug = (slot: ReturnType<typeof A>): Suggestion => ({ best: { slot, rule: 'R3', score: 80, reason: 'x', free: 1 }, alternatives: [], reasons: ['x'] });
const used = async (sid: string, key: string) => (await adminGet('shelves', sid)).slots[key].used;
const events = () => adminCount('locationEvents');

let adminUid = '';
beforeAll(async () => {
  adminUid = (await createUser('admin@college.edu', { role: 'admin' })).uid;
  await createUser('alice@college.edu');
});
beforeEach(async () => {
  await clearFirestore();
  await shelf('SH-A', 1);
  await shelf('SH-REF', 2);
  await adminSet('config', 'shelfRules', { v: 1, referencePolicy: 'ref_shelf', referenceShelf: 'SH-REF', referenceRow: 1, callRanges: [] });
  await signInAs('admin@college.edu');
});

describe('confirmPlacement', () => {
  it('places a copy: loc, mirrors, counters, titleMemory, event and task done in one commit', async () => {
    await copy(1);
    await adminSet('reshelveTasks', 'RT-1', { copyId: 'LIB1:ACC-1', title: 'Algo', status: 'pending', createdAt: 'x' });
    const res = await confirmPlacement({ copyId: 'LIB1:ACC-1', slot: A(2, 1), reason: 'reshelve', suggestion: sug(A(2, 1)), taskId: 'RT-1', now: '2026-12-12T00:00:00.000Z' });
    expect(res).toMatchObject({ source: 'suggest', accepted: true, changed: true, slot: A(2, 1) });
    const b = await adminGet('books', 'LIB1:ACC-1');
    expect(b.loc).toEqual({ shelfId: 'SH-A', bay: 2, row: 1, confirmedAt: '2026-12-12T00:00:00.000Z', confirmedBy: adminUid, source: 'suggest' });
    expect([b.shelfId, b.row, b.lastSeenAt]).toEqual(['SH-A', 1, '2026-12-12T00:00:00.000Z']);
    expect(await used('SH-A', 'B02R1')).toBe(1);
    const t = await adminGet('titles', 'T1');
    expect(t.locMemory).toMatchObject({ home: A(2, 1), counts: { 'SH-A:B2:R1': 1 }, current: { 'SH-A:B2:R1': 1 }, lastAt: '2026-12-12T00:00:00.000Z' });
    expect(await events()).toBe(1);
    expect(await adminGet('reshelveTasks', 'RT-1')).toMatchObject({ status: 'done', doneBy: adminUid, finalSlot: A(2, 1) });
  });

  it('moving decrements the old slot and increments the new', async () => {
    await shelf('SH-A', 1, { B01R1: 1 });
    await copy(1, { loc: { ...A(1, 1), source: 'seed' } });
    await confirmPlacement({ copyId: 'LIB1:ACC-1', slot: A(3, 2), reason: 'move' });
    expect(await used('SH-A', 'B01R1')).toBe(0);
    expect(await used('SH-A', 'B03R2')).toBe(1);
  });

  it('used never goes below 0 when the old slot counter is already 0', async () => {
    await copy(1, { loc: { ...A(1, 1), source: 'seed' } });
    await confirmPlacement({ copyId: 'LIB1:ACC-1', slot: A(1, 2), reason: 'move' });
    expect(await used('SH-A', 'B01R1')).toBe(0);
  });

  it('full target slot rejects with SlotFullError and writes nothing', async () => {
    await shelf('SH-A', 1, { B01R1: 2 });
    await copy(1);
    await expect(confirmPlacement({ copyId: 'LIB1:ACC-1', slot: A(1, 1), reason: 'add' })).rejects.toBeInstanceOf(SlotFullError);
    expect((await adminGet('books', 'LIB1:ACC-1')).loc).toBeNull();
    expect(await used('SH-A', 'B01R1')).toBe(2);
    expect(await events()).toBe(0);
  });

  it('slot outside geometry rejected', async () => {
    await copy(1);
    await expect(confirmPlacement({ copyId: 'LIB1:ACC-1', slot: A(9, 1), reason: 'add' })).rejects.toBeInstanceOf(SlotOutsideGeometryError);
    await expect(confirmPlacement({ copyId: 'LIB1:ACC-1', slot: { shelfId: 'NOPE', bay: 1, row: 1 }, reason: 'add' })).rejects.toBeInstanceOf(SlotOutsideGeometryError);
  });

  it('reference copy cannot be placed outside the reference area', async () => {
    await copy(2, { resourceType: 'reference' });
    await expect(confirmPlacement({ copyId: 'LIB1:ACC-2', slot: A(1, 1), reason: 'add' })).rejects.toBeInstanceOf(ReferenceSlotError);
    const ok = await confirmPlacement({ copyId: 'LIB1:ACC-2', slot: { shelfId: 'SH-REF', bay: 1, row: 1 }, reason: 'add' });
    expect(ok.changed).toBe(true);
  });

  it('same-slot confirm is changed:false and does not touch counters', async () => {
    await shelf('SH-A', 1, { B01R1: 1 });
    await copy(1, { loc: { ...A(1, 1), source: 'seed' } });
    const r = await confirmPlacement({ copyId: 'LIB1:ACC-1', slot: A(1, 1), reason: 'reshelve' });
    expect(r.changed).toBe(false);
    expect(await used('SH-A', 'B01R1')).toBe(1);
    expect((await adminGet('books', 'LIB1:ACC-1')).loc.source).toBe('manual');
  });

  it('override: source override, accepted false, overrideNote stored', async () => {
    await copy(1);
    const r = await confirmPlacement({ copyId: 'LIB1:ACC-1', slot: A(3, 1), reason: 'reshelve', suggestion: sug(A(1, 1)), overrideNote: 'shelf was full of boxes' });
    expect(r).toMatchObject({ source: 'override', accepted: false });
    const ev = await adminGet('locationEvents', (await listEventIds())[0]);
    expect(ev).toMatchObject({ accepted: false, overrideNote: 'shelf was full of boxes', suggested: { slot: A(1, 1), rule: 'R3', score: 80 }, actorUid: adminUid, reason: 'reshelve', copyId: 'LIB1:ACC-1', dept: 'CSE', callNo: '005.1' });
  });

  it('audit reason sets source audit', async () => {
    await copy(1);
    expect((await confirmPlacement({ copyId: 'LIB1:ACC-1', slot: A(1, 2), reason: 'audit' })).source).toBe('audit');
  });

  it('double confirm of a done task writes exactly one event', async () => {
    await copy(1);
    await adminSet('reshelveTasks', 'RT-1', { copyId: 'LIB1:ACC-1', title: 'Algo', status: 'pending', createdAt: 'x' });
    const args = { copyId: 'LIB1:ACC-1', slot: A(1, 1), reason: 'reshelve' as const, taskId: 'RT-1' };
    const [r1, r2] = [await confirmPlacement(args), await confirmPlacement(args)];
    expect(r1.changed).toBe(true);
    expect(r2.changed).toBe(false);
    expect(await events()).toBe(1);
    expect(await used('SH-A', 'B01R1')).toBe(1);
  });

  it('home follows the majority of current copies and counts keep the top 5', async () => {
    await shelf('SH-A', 1, {}, 5);
    for (let i = 1; i <= 7; i++) await copy(i);
    await confirmPlacement({ copyId: 'LIB1:ACC-1', slot: A(1, 1), reason: 'add' });
    await confirmPlacement({ copyId: 'LIB1:ACC-2', slot: A(2, 1), reason: 'add' });
    await confirmPlacement({ copyId: 'LIB1:ACC-3', slot: A(2, 1), reason: 'add' });
    expect((await adminGet('titles', 'T1')).locMemory.home).toEqual(A(2, 1));
    await confirmPlacement({ copyId: 'LIB1:ACC-2', slot: A(1, 1), reason: 'move' });
    await confirmPlacement({ copyId: 'LIB1:ACC-3', slot: A(1, 1), reason: 'move' });
    expect((await adminGet('titles', 'T1')).locMemory.home).toEqual(A(1, 1));
    expect((await adminGet('titles', 'T1')).locMemory.current).toEqual({ 'SH-A:B1:R1': 3 });
    const targets = [A(3, 1), A(3, 2), A(2, 2), A(1, 2), A(2, 1)];
    for (let i = 0; i < 4; i++) await confirmPlacement({ copyId: `LIB1:ACC-${4 + i}`, slot: targets[i], reason: 'add' });
    expect(Object.keys((await adminGet('titles', 'T1')).locMemory.counts).length).toBeLessThanOrEqual(5);
  });

  it('concurrent: 10 simultaneous confirms into a slot with cap 3 never exceed cap or go negative', async () => {
    await shelf('SH-A', 1, {}, 3);
    for (let i = 1; i <= 10; i++) await copy(i, { titleId: `T${i}` });
    const results = await Promise.allSettled(
      Array.from({ length: 10 }, (_, i) => confirmPlacement({ copyId: `LIB1:ACC-${i + 1}`, slot: A(1, 1), reason: 'add' }))
    );
    const ok = results.filter((r) => r.status === 'fulfilled').length;
    for (const r of results) {
      if (r.status === 'rejected') expect(r.reason instanceof SlotFullError || ['aborted', 'failed-precondition'].includes((r.reason as any).code)).toBe(true);
    }
    const u = await used('SH-A', 'B01R1');
    expect(u).toBe(ok);
    expect(u).toBeLessThanOrEqual(3);
    expect(u).toBeGreaterThanOrEqual(0);
    expect(await events()).toBe(ok);
  });

  it('concurrent moves between two slots keep used(A)+used(B) equal to copies placed', async () => {
    await shelf('SH-A', 1, {}, 10);
    for (let i = 1; i <= 6; i++) await copy(i, { titleId: `T${i}` });
    for (let i = 1; i <= 6; i++) await confirmPlacement({ copyId: `LIB1:ACC-${i}`, slot: A(1, 1), reason: 'add' });
    await Promise.allSettled(Array.from({ length: 6 }, (_, i) => confirmPlacement({ copyId: `LIB1:ACC-${i + 1}`, slot: A(2, 1), reason: 'move' })));
    const total = (await used('SH-A', 'B01R1')) + (await used('SH-A', 'B02R1'));
    expect(total).toBe(6);
  });

  it('student session cannot place (permission denied)', async () => {
    await copy(1);
    await signInAs('alice@college.edu');
    await expect(confirmPlacement({ copyId: 'LIB1:ACC-1', slot: A(1, 1), reason: 'add' })).rejects.toBeDefined();
    expect((await adminGet('books', 'LIB1:ACC-1')).loc).toBeNull();
  });
});

async function listEventIds(): Promise<string[]> {
  const http = require('http');
  return new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port: 8080, path: '/v1/projects/demo-library/databases/(default)/documents/locationEvents', headers: { Authorization: 'Bearer owner' } }, (res: any) => {
      let buf = '';
      res.on('data', (c: string) => (buf += c));
      res.on('end', () => resolve((JSON.parse(buf).documents || []).map((d: any) => d.name.split('/').pop())));
    }).on('error', reject);
  });
}

describe('rule-change suggestions and setup summary', () => {
  const range = (bay: number, shelfId = 'SH-A') => ({ shelfId, bay, from: '621.30', to: '621.50' });
  const sugg = (id: string, over: Record<string, unknown> = {}) => ({
    id, rangeIndex: 1, from: { shelfId: 'SH-A', bay: 2, fromCall: '621.30', toCall: '621.50' }, to: { shelfId: 'SH-A', bay: 3 },
    count: 3, status: 'open', text: 'Update range 621.30-621.50 to Bay 3?', ...over
  });
  beforeEach(async () => {
    await adminSet('config', 'shelfRules', { v: 4, referencePolicy: 'ref_shelf', referenceShelf: 'SH-REF', referenceRow: 1, callRanges: [range(1), range(2), range(3)] });
    await adminSet('shelfModel', 'suggestions', { items: [sugg('RS-a'), sugg('RS-b', { rangeIndex: 0, from: { shelfId: 'SH-A', bay: 9, fromCall: '1', toCall: '2' } })], generatedAt: 'x' });
  });

  it('applyRangeSuggestion changes only the matched range, bumps v and marks it applied', async () => {
    await applyRangeSuggestion(sugg('RS-a') as any);
    const r = await adminGet('config', 'shelfRules');
    expect(r.v).toBe(5);
    expect(r.callRanges).toEqual([range(1), { ...range(3) }, range(3)]);
    const items = (await adminGet('shelfModel', 'suggestions')).items;
    expect(items.find((i: any) => i.id === 'RS-a').status).toBe('applied');
    expect(items.find((i: any) => i.id === 'RS-b').status).toBe('open');
  });

  it('a stale suggestion is refused and nothing changes', async () => {
    await expect(applyRangeSuggestion(sugg('RS-b', { rangeIndex: 0, from: { shelfId: 'SH-A', bay: 9, fromCall: '1', toCall: '2' } }) as any)).rejects.toBeInstanceOf(StaleSuggestionError);
    const r = await adminGet('config', 'shelfRules');
    expect(r.v).toBe(4);
    expect(r.callRanges).toEqual([range(1), range(2), range(3)]);
  });

  it('dismissSuggestion marks only that item dismissed', async () => {
    await dismissSuggestion('RS-a');
    const items = (await adminGet('shelfModel', 'suggestions')).items;
    expect(items.map((i: any) => i.status)).toEqual(['dismissed', 'open']);
  });

  it('loadSetupSummary reports per-shelf fill, open suggestions and the latest run', async () => {
    await shelf('SH-A', 1, { B01R1: 2, B02R2: 1 });
    await adminSet('placementRuns', 'run-1', { createdAt: '2026-12-01T00:00:00.000Z', status: 'applied', copies: 3 });
    await adminSet('placementRuns', 'run-2', { createdAt: '2026-12-02T00:00:00.000Z', status: 'applied', copies: 5 });
    const s = await loadSetupSummary();
    const a = s.shelves.find((x) => x.id === 'SH-A')!;
    expect(a).toMatchObject({ bays: 3, rows: 2, slotCapacity: 2, placed: 3, capacity: 12, fillPct: 25 });
    expect(s.suggestions.map((x) => x.id)).toEqual(['RS-a', 'RS-b']);
    expect(s.lastRun).toMatchObject({ id: 'run-2' });
  });
});
