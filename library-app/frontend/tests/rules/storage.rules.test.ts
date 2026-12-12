import { initializeTestEnvironment, RulesTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { getBytes, ref, uploadBytes } from 'firebase/storage';
import { Who, ctx } from './helpers';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-library', storage: { host: '127.0.0.1', port: 9199 } });
});
afterAll(async () => {
  await env.cleanup();
});
beforeEach(async () => {
  await env.clearStorage();
});

const st = (who: Who) => ctx(env, who).storage();
const bytes = (n: number) => new Uint8Array(n);
const put = (who: Who, p: string, n: number, contentType: string) =>
  uploadBytes(ref(st(who), p), bytes(n), { contentType });
const seedFile = (p: string, contentType = 'application/gzip') =>
  env.withSecurityRulesDisabled(async (c) => {
    await uploadBytes(ref(c.storage(), p), bytes(10), { contentType });
  });
const read = (who: Who, p: string) => getBytes(ref(st(who), p));

describe('storage rules', () => {
  it('packs: students read, nobody writes (server only)', async () => {
    await seedFile('packs/catalog.v1.json.gz');
    await assertSucceeds(read('alice', 'packs/catalog.v1.json.gz'));
    await assertFails(put('alice', 'packs/x.json.gz', 10, 'application/gzip'));
    await assertFails(put('admin', 'packs/x.json.gz', 10, 'application/gzip'));
  });
  it('ambient: admin writes audio/mp4 under 300 KB; students read only', async () => {
    await assertSucceeds(put('admin', 'ambient/pad.m4a', 100 * 1024, 'audio/mp4'));
    await assertFails(put('admin', 'ambient/big.m4a', 400 * 1024, 'audio/mp4'));
    await assertFails(put('admin', 'ambient/pad.mp3', 1024, 'audio/mpeg'));
    await assertFails(put('alice', 'ambient/s.m4a', 1024, 'audio/mp4'));
    await assertSucceeds(read('alice', 'ambient/pad.m4a'));
  });
  it('cms/img: admin writes images under 500 KB', async () => {
    await assertSucceeds(put('admin', 'cms/img/a.png', 100 * 1024, 'image/png'));
    await assertFails(put('admin', 'cms/img/big.png', 600 * 1024, 'image/png'));
    await assertFails(put('admin', 'cms/img/a.pdf', 1024, 'application/pdf'));
    await assertFails(put('alice', 'cms/img/s.png', 1024, 'image/png'));
    await assertSucceeds(read('alice', 'cms/img/a.png'));
  });
  it('cms/img: editor may upload images, club owner and student may not; ambient stays admin only', async () => {
    await assertSucceeds(put('editor', 'cms/img/e.png', 100 * 1024, 'image/png'));
    await assertFails(put('editor', 'cms/img/big.png', 600 * 1024, 'image/png'));
    await assertFails(put('clubOwner', 'cms/img/o.png', 1024, 'image/png'));
    await assertFails(put('editor', 'ambient/e.m4a', 1024, 'audio/mp4'));
    await assertFails(put('editor', 'exports/e.csv', 10, 'text/csv'));
  });
  it('exports: admin only', async () => {
    await assertSucceeds(put('admin', 'exports/p.csv', 100, 'text/csv'));
    await assertSucceeds(read('admin', 'exports/p.csv'));
    await assertFails(read('alice', 'exports/p.csv'));
    await assertFails(put('alice', 'exports/q.csv', 100, 'text/csv'));
  });
  it('unknown paths are denied, even to admin', async () => {
    await assertFails(put('admin', 'random/x.bin', 10, 'application/octet-stream'));
  });
  it.each(['anon', 'unverifiedAdmin', 'offdomainAdmin', 'lookalikeAdmin', 'lookalike2Admin'] as Who[])(
    '%s is denied on every path',
    async (who) => {
      await seedFile('packs/catalog.v1.json.gz');
      await assertFails(read(who, 'packs/catalog.v1.json.gz'));
      await assertFails(put(who, 'exports/q.csv', 10, 'text/csv'));
      await assertFails(put(who, 'cms/img/q.png', 10, 'image/png'));
    }
  );
});
