import type { Manifest, ManifestSource } from './manifest';
import type { PackStore } from './packStore';
import { sha256Hex, utf8Length } from './sha256';

export class PackError extends Error {}

export interface SyncDeps {
  manifest: ManifestSource;
  store: PackStore;
  fetchText: (url: string) => Promise<string>;
  /** Re-hash a cached pack before trusting it (off by default: it was verified when written). */
  verifyCache?: boolean;
}
export interface SyncResult {
  text: string;
  v: number;
  source: 'cache' | 'network' | 'stale-cache';
}

const KEEP = 2;
const GZIP_MAGIC = '\u001f\u008b';

async function newestCached(name: string, store: PackStore): Promise<{ text: string; v: number } | null> {
  const versions = (await store.versions(name)).sort((a, b) => b - a);
  for (const v of versions) {
    const text = await store.read(name, v);
    if (text) return { text, v };
  }
  return null;
}

/**
 * Returns the pack text for the manifest's current version, downloading only when that version is not cached.
 * Falls back to the newest cached copy when offline or when a download fails verification.
 */
export async function syncPack(name: string, deps: SyncDeps): Promise<SyncResult> {
  const { manifest, store, fetchText } = deps;
  let m: Manifest | null = null;
  try {
    m = await manifest.get();
  } catch {
    m = null;
  }
  const entry = m?.packs?.[name];
  if (!entry) {
    const cached = await newestCached(name, store);
    if (cached) return { ...cached, source: 'stale-cache' };
    throw new PackError(`pack "${name}" is not published and nothing is cached`);
  }

  const have = await store.read(name, entry.v);
  if (have && (!deps.verifyCache || sha256Hex(have) === entry.sha256)) return { text: have, v: entry.v, source: 'cache' };
  if (have) await store.remove(name, entry.v); // corrupt cache entry

  try {
    const text = await fetchText(entry.url);
    if (text.startsWith(GZIP_MAGIC)) throw new PackError('gzip body not decoded by the network stack');
    if (utf8Length(text) !== entry.bytes) throw new PackError(`pack "${name}" has the wrong size`);
    if (sha256Hex(text) !== entry.sha256) throw new PackError(`pack "${name}" failed its checksum`);
    await store.write(name, entry.v, text);
    const versions = await store.versions(name);
    for (const old of versions.sort((a, b) => b - a).slice(KEEP)) await store.remove(name, old);
    return { text, v: entry.v, source: 'network' };
  } catch (err) {
    const cached = await newestCached(name, store);
    if (cached) return { ...cached, source: 'stale-cache' };
    throw err instanceof PackError ? err : new PackError(`could not download pack "${name}": ${(err as Error)?.message}`);
  }
}
