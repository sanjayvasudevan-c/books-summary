import { execFileSync } from 'child_process';
import { mkdtempSync, readFileSync, readdirSync } from 'fs';
import { gunzipSync } from 'zlib';
import { tmpdir } from 'os';
import { join, resolve } from 'path';
import { readStats, resetReads } from '../../../tests/support/readCounter';
import { requirePackPython } from '../../../tests/support/packPython';
import { adminSet, clearFirestore, createUser, signInAs } from '../../../tests/support/emulatorAuth';

jest.mock('firebase/firestore', () =>
  require('../../../tests/support/readCounter').wrapFirestore(jest.requireActual('firebase/firestore'))
);

import { FirestoreBookRepository, FirestoreLendingRepository } from '../firestoreAdapter';
import { loadCatalog, resetCatalogForTests } from '../catalogRepository';
import { memoryPackStore } from '../packs/packStore';
import { getAvailability, invalidateAvailability } from '../availabilityRepository';

const root = resolve(__dirname, '../../../..');
const xlsx = resolve(root, '../data/CIT_Library_Organized.xlsx');
// Fails loudly (does not skip) when no Python is configured: this suite is the read-budget gate for the open path.
const py = requirePackPython(xlsx);

const GZ_BUDGET = 300_000;
const RAW_BUDGET = 1_200_000;

describe('open path: reads and size budget', () => {
  let rawText = '';
  let manifestEntry: Record<string, unknown> = {};
  let gzBytes = 0;
  const books = new FirestoreBookRepository();
  const lending = new FirestoreLendingRepository();

  beforeAll(async () => {
    const out = mkdtempSync(join(tmpdir(), 'openpath-'));
    execFileSync(py, [join(root, 'backend/scripts/build_packs.py'), '--out', out], { stdio: 'pipe' });
    const manifest = JSON.parse(readFileSync(join(out, 'manifest.json'), 'utf8'));
    const gz = readdirSync(out).find((f) => f.endsWith('.json.gz'))!;
    const gzBuf = readFileSync(join(out, gz));
    gzBytes = gzBuf.length;
    rawText = gunzipSync(gzBuf).toString('utf8');
    manifestEntry = { ...manifest.packs.catalog, url: 'mem://catalog' };
    await createUser('alice@college.edu');
  });

  beforeEach(async () => {
    await clearFirestore();
    resetCatalogForTests();
    invalidateAvailability();
    await adminSet('meta', 'manifest', { packs: { catalog: manifestEntry } });
    await adminSet('availability', 'cse', { counts: { T1: 2 }, backOn: {} });
    for (let i = 1; i <= 200; i++)
      await adminSet('books', `LIB1:ACC-${i}`, {
        id: `LIB1:ACC-${i}`, accNo: i, titleId: `T${(i % 20) + 1}`, title: `Title ${i}`, author: 'A', category: 'Computer Science',
        shelfId: 'SH-CS-1', row: 1, status: 'on_shelf', resourceType: 'issuable', availDept: 'cse'
      });
  });

  it('pack size is within budget', () => {
    console.log(`PACK gz=${gzBytes} raw=${Buffer.byteLength(rawText)}`);
    expect(gzBytes).toBeLessThanOrEqual(GZ_BUDGET);
    expect(Buffer.byteLength(rawText)).toBeLessThanOrEqual(RAW_BUDGET);
  });

  it('cold open reads at most 10 documents (1 book, 0 titles); warm open downloads nothing and reads at most 8', async () => {
    const { uid } = await signInAs('alice@college.edu');
    await adminSet('loans', 'L1', { loanId: 'L1', studentUid: uid, status: 'active', bookId: 'LIB1:ACC-5', bookTitle: 'Title 5' });
    await adminSet('activeRequests', 'R1', { studentUid: uid, type: 'borrow', status: 'pending', bookId: 'LIB1:ACC-6' });

    const store = memoryPackStore();
    let fetches = 0;
    const fetchText = async () => {
      fetches += 1;
      return rawText;
    };
    const open = async () => {
      const catalog = await loadCatalog({ store, fetchText, fresh: true });
      await lending.getUserActiveLoans();
      await lending.getUserPendingBorrowRequests();
      const a = await getAvailability('cse');
      const scanned = await books.getBookById('LIB1:ACC-7');
      return { catalog, a, scanned };
    };

    resetReads();
    const cold = await open();
    const c = readStats();
    console.log(`COLD OPEN docs=${c.docs} calls=${c.calls} ${JSON.stringify(c.byCollection)} fetches=${fetches}`);
    expect(cold.catalog.total).toBe(4223);
    expect(cold.scanned?.accNo).toBe(7);
    expect(fetches).toBe(1);
    expect(c.docs).toBeLessThanOrEqual(10);
    expect(c.byCollection.books ?? 0).toBeLessThanOrEqual(1);
    expect(c.byCollection.titles ?? 0).toBe(0);

    invalidateAvailability();
    resetReads();
    await open();
    const w = readStats();
    console.log(`WARM OPEN docs=${w.docs} calls=${w.calls} ${JSON.stringify(w.byCollection)} fetches=${fetches}`);
    expect(fetches).toBe(1); // no second pack download
    expect(w.docs).toBeLessThanOrEqual(8);
    expect(w.byCollection.titles ?? 0).toBe(0);
  });
});
