import { execFileSync } from 'child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync } from 'fs';
import { tmpdir } from 'os';
import { join, resolve } from 'path';
import { decodeCatalogPack } from '../catalogRepository';
import { sha256Hex } from '../packs/sha256';

jest.mock('../../config/firebase', () => ({ db: {}, auth: {} }));
jest.mock('firebase/firestore', () => ({ doc: jest.fn(), getDoc: jest.fn() }));

const py = process.env.PACK_PYTHON || '/tmp/claude-0/s/577446682769/scratchpad/venv/bin/python';
const root = resolve(__dirname, '../../../..');
const xlsx = resolve(root, '../data/CIT_Library_Organized.xlsx');
const run = existsSync(py) && existsSync(xlsx) ? it : it.skip;

run('decodes the real catalog pack: 4223 titles, searches fast, hash matches', () => {
  const out = mkdtempSync(join(tmpdir(), 'pack-'));
  execFileSync(py, [join(root, 'backend/scripts/build_packs.py'), '--out', out], { stdio: 'pipe' });
  const manifest = JSON.parse(readFileSync(join(out, 'manifest.json'), 'utf8'));
  const gz = readdirSync(out).find((f) => f.endsWith('.json.gz'))!;
  const text = require('zlib').gunzipSync(readFileSync(join(out, gz))).toString('utf8');
  expect(sha256Hex(text)).toBe(manifest.packs.catalog.sha256);
  const c = decodeCatalogPack(text);
  expect(c.total).toBe(4223);
  expect(c.copyTotal).toBe(22840);
  const qs = ['algorithms', 'heat transfer', 'cormen', 'database', 'thermodynamics', 'circuits', 'steam table', 'python', 'kothandaraman', 'ece'];
  const t0 = Date.now();
  for (let i = 0; i < 20; i++) c.search(qs[i % qs.length]);
  const per = (Date.now() - t0) / 20;
  console.log(`REAL PACK search avg ${per.toFixed(1)} ms; gz ${manifest.packs.catalog.bytes} raw bytes`);
  expect(per).toBeLessThan(200);
  expect(c.search('steam table')[0].id).toBe('T4046');
});
