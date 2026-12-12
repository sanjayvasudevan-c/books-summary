import { readStats, resetReads } from '../../../../tests/support/readCounter';

jest.mock('firebase/firestore', () => require('../../../../tests/support/readCounter').wrapFirestore(jest.requireActual('firebase/firestore')));

import { confirmPlacement, SlotFullError } from '../shelfRepository';
import { confirmTask, createReshelveTask, listPendingTasks, refreshTaskSuggestion, suggestForCopy, suggestForNewBook } from '../shelfService';
import { shelfSlotKey } from '../slots';
import { indexOf, CatalogTitle } from '../../catalogRepository';
import { Book } from '../../../types';
import { adminGet, adminSet, clearFirestore, createUser, signInAs } from '../../../../tests/support/emulatorAuth';

const ids = ['SH-CS-1', 'SH-CS-2', 'SH-EC-1', 'SH-ME-1', 'SH-PH-1', 'SH-CE-1', 'SH-REF-1'];
const slotsOf = (bays: number, rows: number, cap: number) => {
  const o: Record<string, { cap: number; used: number }> = {};
  for (let b = 1; b <= bays; b++) for (let r = 1; r <= rows; r++) o[shelfSlotKey(b, r)] = { cap, used: 0 };
  return o;
};
const ct = (id: string, callNo: string): CatalogTitle => ({ id, title: `Title ${id}`, authors: [], departments: ['CSE'], callNo, copies: 1, issuable: 1, hasContent: false, acc0: 1, section: 'SH-CS-1', topics: [] });
const catalog = indexOf([ct('N1', '005.12'), ct('N2', '005.14'), ct('N3', '005.20'), ct('N4', '600'), ct('N5', '700'), ct('T1', '005.13')], ['CSE']);
const copyDoc = (acc: number, extra: Record<string, unknown> = {}) => ({
  accNo: acc, titleId: 'T1', title: 'Algo', department: 'CSE', callNo: '005.13', status: 'on_shelf', resourceType: 'issuable', shelfId: 'SH-CS-1', row: 1, loc: null, ...extra
});
const asBook = (acc: number, extra: Record<string, unknown> = {}) => ({ id: `LIB1:ACC-${acc}`, ...copyDoc(acc, extra) }) as unknown as Book;

beforeAll(async () => {
  await createUser('admin@college.edu', { role: 'admin' });
});
beforeEach(async () => {
  await clearFirestore();
  for (let i = 0; i < ids.length; i++) {
    await adminSet('shelves', ids[i], { label: `North Shelf ${i + 1}`, order: i + 1, bays: 3, rows: 3, slotCapacity: 2, zoneDepts: [], slots: slotsOf(3, 3, 2) });
  }
  await adminSet('config', 'shelfRules', { v: 1, deptDefault: { CSE: ['SH-CS-1'] }, callRanges: [], referencePolicy: 'ref_shelf', referenceShelf: 'SH-REF-1', referenceRow: 1, fillTarget: 0.8, nearFull: 0.9, bulkCopyThreshold: 40, textbookBank: { enabled: false, shelfId: null } });
  await adminSet('shelfModel', 'dept', { counts: { CSE: { 'SH-CS-1:B2': 5 } }, processedUntil: '' });
  await signInAs('admin@college.edu');
  resetReads();
});

describe('suggestions', () => {
  it('suggestForCopy reads a bounded number of docs for a copy with a call number', async () => {
    await adminSet('titles', 'N1', { locMemory: { home: { shelfId: 'SH-CS-1', bay: 3, row: 1 }, counts: {}, current: {} } });
    await adminSet('titles', 'N2', { locMemory: { home: { shelfId: 'SH-CS-1', bay: 3, row: 1 }, counts: {}, current: {} } });
    const s = await suggestForCopy(asBook(1), { catalog });
    expect(s.best.slot.shelfId).toBe('SH-CS-1');
    const r = readStats();
    expect(r.docs).toBeLessThanOrEqual(15);
    expect(r.byCollection.shelves).toBe(7);
  });

  it('a title with memory yields R3 then, after confirmPlacement, R1 for the same copy', async () => {
    await adminSet('books', 'LIB1:ACC-1', copyDoc(1));
    await adminSet('titles', 'T1', { locMemory: { home: { shelfId: 'SH-CS-1', bay: 2, row: 2 }, counts: { 'SH-CS-1:B2:R2': 3 }, current: {} } });
    const first = await suggestForCopy(asBook(1), { catalog });
    expect(first.best.rule).toBe('R3');
    await confirmPlacement({ copyId: 'LIB1:ACC-1', slot: { shelfId: 'SH-CS-1', bay: 1, row: 3 }, reason: 'reshelve' });
    const book = (await adminGet('books', 'LIB1:ACC-1')) as Book;
    const again = await suggestForCopy({ ...book, id: 'LIB1:ACC-1' }, { catalog });
    expect(again.best.rule).toBe('R1');
    expect(again.best.slot).toEqual({ shelfId: 'SH-CS-1', bay: 1, row: 3 });
  });

  it('suggestForNewBook uses the hint shelf when nothing else is known', async () => {
    const s = await suggestForNewBook({ category: 'Electronics', hintShelfId: 'SH-EC-1', title: 'New' }, { catalog });
    expect(s.best.slot.shelfId).toBe('SH-EC-1');
    expect(s.best.rule).toBe('R7');
  });
});

describe('reshelve tasks', () => {
  it('createReshelveTask is idempotent for the same requestId', async () => {
    await adminSet('books', 'LIB1:ACC-1', copyDoc(1));
    const a = await createReshelveTask(asBook(1), 'REQ-9', { catalog, now: '2026-12-12T01:00:00.000Z' });
    const b = await createReshelveTask(asBook(1), 'REQ-9', { catalog, now: '2026-12-12T02:00:00.000Z' });
    expect(a.id).toBe('RT-REQ-9');
    expect(b.createdAt).toBe('2026-12-12T01:00:00.000Z');
    expect((await adminGet('reshelveTasks', 'RT-REQ-9')).status).toBe('pending');
  });

  it('listPendingTasks returns only pending ordered by createdAt', async () => {
    await adminSet('books', 'LIB1:ACC-1', copyDoc(1));
    await adminSet('books', 'LIB1:ACC-2', copyDoc(2));
    await createReshelveTask(asBook(2), 'REQ-B', { catalog, now: '2026-12-12T02:00:00.000Z' });
    const first = await createReshelveTask(asBook(1), 'REQ-A', { catalog, now: '2026-12-12T01:00:00.000Z' });
    await adminSet('reshelveTasks', 'RT-DONE', { copyId: 'LIB1:ACC-3', title: 'x', status: 'done', createdAt: '2026-12-12T00:00:00.000Z' });
    const list = await listPendingTasks();
    expect(list.map((x) => x.id)).toEqual([first.id, 'RT-REQ-B']);
  });

  it('confirmTask with an override stores source override', async () => {
    await adminSet('books', 'LIB1:ACC-1', copyDoc(1));
    const task = await createReshelveTask(asBook(1), 'REQ-1', { catalog });
    const other = task.suggestion.alternatives[0].slot;
    const r = await confirmTask(task, other, 'box in the way');
    expect(r.source).toBe('override');
    expect((await adminGet('books', 'LIB1:ACC-1')).loc.source).toBe('override');
    expect((await adminGet('reshelveTasks', 'RT-REQ-1')).status).toBe('done');
  });

  it('confirmTask on a now-full slot throws SlotFullError and refreshTaskSuggestion returns a different slot', async () => {
    await adminSet('books', 'LIB1:ACC-1', copyDoc(1));
    await adminSet('books', 'LIB1:ACC-2', copyDoc(2));
    await adminSet('books', 'LIB1:ACC-3', copyDoc(3));
    const task = await createReshelveTask(asBook(1), 'REQ-1', { catalog });
    const target = task.suggestion.best.slot;
    await confirmPlacement({ copyId: 'LIB1:ACC-2', slot: target, reason: 'add' });
    await confirmPlacement({ copyId: 'LIB1:ACC-3', slot: target, reason: 'add' });
    await expect(confirmTask(task)).rejects.toBeInstanceOf(SlotFullError);
    const fresh = await refreshTaskSuggestion(task, { catalog });
    expect(fresh.suggestion.best.slot).not.toEqual(target);
    expect((await adminGet('reshelveTasks', 'RT-REQ-1')).suggestion.best.slot).toEqual(fresh.suggestion.best.slot);
  });
});
