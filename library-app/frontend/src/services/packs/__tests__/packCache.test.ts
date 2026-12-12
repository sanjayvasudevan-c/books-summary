import { syncPack, PackError } from '../packCache';
import { memoryPackStore } from '../packStore';
import { sha256Hex } from '../sha256';
import type { Manifest } from '../manifest';

const text = (n: number) => JSON.stringify({ schema: 1, n });
const manifestFor = (v: number, body: string): Manifest => ({
  packs: { catalog: { v, url: `u${v}`, sha256: sha256Hex(body), bytes: Buffer.byteLength(body), rows: 1, publishedAt: 't' } }
});

function setup(body: Record<string, string>, manifest: () => Promise<Manifest | null>) {
  const store = memoryPackStore();
  const fetchText = jest.fn(async (url: string) => {
    if (!(url in body)) throw new Error('offline');
    return body[url];
  });
  return { store, fetchText, deps: { store, fetchText, manifest: { get: manifest } } };
}

describe('syncPack', () => {
  it('downloads once, then serves the cache while the version is unchanged', async () => {
    const b1 = text(1);
    const s = setup({ u1: b1 }, async () => manifestFor(1, b1));
    expect((await syncPack('catalog', s.deps)).source).toBe('network');
    const again = await syncPack('catalog', s.deps);
    expect(again).toMatchObject({ source: 'cache', v: 1, text: b1 });
    expect(s.fetchText).toHaveBeenCalledTimes(1);
  });

  it('downloads on a version bump and keeps only the 2 newest versions', async () => {
    let m = 1;
    const bodies = { u1: text(1), u2: text(2), u3: text(3) };
    const s = setup(bodies, async () => manifestFor(m, bodies[`u${m}` as 'u1']));
    for (m = 1; m <= 3; m++) await syncPack('catalog', s.deps);
    expect(s.fetchText).toHaveBeenCalledTimes(3);
    expect(await s.store.versions('catalog')).toEqual([2, 3]);
  });

  it('discards a truncated or tampered download and falls back to the cache', async () => {
    const good = text(1), bad = text(2);
    let m = 1;
    const s = setup({ u1: good, u2: bad.slice(0, -3) }, async () => manifestFor(m, m === 1 ? good : bad));
    await syncPack('catalog', s.deps);
    m = 2;
    const r = await syncPack('catalog', s.deps);
    expect(r).toMatchObject({ source: 'stale-cache', v: 1 });
    expect(await s.store.versions('catalog')).toEqual([1]);
  });

  it('throws PackError when the download is bad and nothing is cached', async () => {
    const body = text(1);
    const s = setup({ u1: body + ' ' }, async () => manifestFor(1, body));
    await expect(syncPack('catalog', s.deps)).rejects.toBeInstanceOf(PackError);
    expect(await s.store.versions('catalog')).toEqual([]);
  });

  it('uses the newest cache when the manifest is unreachable (offline)', async () => {
    const body = text(1);
    let online = true;
    const s = setup({ u1: body }, async () => {
      if (!online) throw new Error('offline');
      return manifestFor(1, body);
    });
    await syncPack('catalog', s.deps);
    online = false;
    expect(await syncPack('catalog', s.deps)).toMatchObject({ source: 'stale-cache', text: body });
  });

  it('reports a pack that is still gzip-encoded', async () => {
    const body = '\u001f\u008bxxxx';
    const s = setup({ u1: body }, async () => manifestFor(1, body));
    await expect(syncPack('catalog', s.deps)).rejects.toThrow(/gzip/);
  });

  it('offline with an empty cache fails clearly', async () => {
    const s = setup({}, async () => null);
    await expect(syncPack('catalog', s.deps)).rejects.toBeInstanceOf(PackError);
  });

  it('re-downloads when the cached file for the current version is corrupt and verifyCache is on', async () => {
    const body = text(1);
    const s = setup({ u1: body }, async () => manifestFor(1, body));
    await s.store.write('catalog', 1, 'garbage');
    const r = await syncPack('catalog', { ...s.deps, verifyCache: true });
    expect(r).toMatchObject({ source: 'network', text: body });
  });
});
