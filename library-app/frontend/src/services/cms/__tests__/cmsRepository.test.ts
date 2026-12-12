jest.mock('../../../config/firebase', () => ({ db: {}, auth: {} }));

type Row = Record<string, any>;
const mockStore: Record<string, Record<string, Row>> = {};
const mockWrites: { op: string; col: string; id: string; data?: Row }[] = [];
let mockAutoId = 0;

jest.mock('firebase/firestore', () => ({
  collection: (_db: unknown, col: string) => ({ col }),
  doc: (a: any, col?: string, id?: string) => (col ? { col, id } : { col: a.col, id: `auto${++mockAutoId}` }),
  documentId: () => '__name__',
  where: (f: string, op: string, v: unknown) => ({ k: 'where', f, op, v }),
  orderBy: (f: string, dir: string) => ({ k: 'order', f, dir }),
  limit: (n: number) => ({ k: 'limit', n }),
  startAfter: (...v: unknown[]) => ({ k: 'after', v }),
  query: (c: any, ...cs: any[]) => ({ col: c.col, cs }),
  getDoc: async (r: any) => {
    const d = mockStore[r.col]?.[r.id];
    return { exists: () => !!d, id: r.id, data: () => d };
  },
  setDoc: async (r: any, data: Row) => {
    (mockStore[r.col] ||= {})[r.id] = data;
    mockWrites.push({ op: 'set', col: r.col, id: r.id, data });
  },
  deleteDoc: async (r: any) => {
    delete mockStore[r.col]?.[r.id];
    mockWrites.push({ op: 'delete', col: r.col, id: r.id });
  },
  getDocs: async (q: any) => ({ docs: mockRun(q).map(([id, d]) => ({ id, data: () => d })) }),
  getCountFromServer: async (q: any) => ({ data: () => ({ count: mockRun({ ...q, cs: q.cs.filter((c: any) => c.k === 'where') }).length }) })
}));

function mockRun(q: any): [string, Row][] {
  let rows = Object.entries(mockStore[q.col] ?? {});
  for (const c of q.cs) if (c.k === 'where') rows = rows.filter(([, d]) => d[c.f] === c.v);
  rows.sort(([ia, a], [ib, b]) => (b.updatedAt === a.updatedAt ? (ib < ia ? -1 : 1) : b.updatedAt < a.updatedAt ? -1 : 1));
  const after = q.cs.find((c: any) => c.k === 'after');
  if (after) rows = rows.filter(([id, d]) => d.updatedAt < after.v[0] || (d.updatedAt === after.v[0] && id < after.v[1]));
  const lim = q.cs.find((c: any) => c.k === 'limit');
  return lim ? rows.slice(0, lim.n) : rows;
}

import { cmsRepository } from '../cmsRepository';

const actor = { uid: 'u1' };
beforeEach(() => {
  for (const k of Object.keys(mockStore)) delete mockStore[k];
  mockWrites.length = 0;
  mockAutoId = 0;
});

describe('cmsRepository', () => {
  it('creates a draft with version 0, ISO stamps and the natural key as id', async () => {
    const d = await cmsRepository.saveDraft('topic', null, { slug: 'linux', name: 'Linux', status: 'published', version: 9 }, actor);
    expect(d.id).toBe('linux');
    expect(mockStore.topics.linux).toMatchObject({ slug: 'linux', status: 'draft', version: 0, isMock: false, updatedBy: 'u1' });
    expect(mockStore.topics.linux.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('posts and reels get a generated id; posts carry their kind', async () => {
    const a = await cmsRepository.saveDraft('article', null, { title: 'A' }, actor);
    expect(a.id).toBe('auto1');
    expect(mockStore.posts.auto1.kind).toBe('article');
    expect((await cmsRepository.saveDraft('reel', null, { headline: 'h' }, actor)).id).toBe('auto2');
  });

  it('update never changes status or version, keeps server fields, and drops cleared optional fields', async () => {
    mockStore.clubs = { tech: { slug: 'tech', name: 'Tech', tagline: 'old', status: 'published', version: 4, publishedAt: 'P', updatedAt: '2026-01-01T00:00:00Z' } };
    await cmsRepository.saveDraft('club', 'tech', { slug: 'tech', name: 'Tech 2', status: 'draft', version: 0, publishedAt: 'X' }, actor);
    const saved = mockStore.clubs.tech;
    expect(saved).toMatchObject({ name: 'Tech 2', status: 'published', version: 4, publishedAt: 'P', updatedBy: 'u1' });
    expect('tagline' in saved).toBe(false);
    expect(saved.updatedAt > '2026-01-01').toBe(true);
  });

  it('pages 50 at a time with a stable cursor and filters by status and by kind', async () => {
    mockStore.posts = {};
    for (let i = 0; i < 120; i++) {
      mockStore.posts[`p${String(i).padStart(3, '0')}`] = { kind: i % 4 === 0 ? 'podcast' : 'article', status: i % 2 ? 'draft' : 'published', updatedAt: `2026-01-01T00:${String(Math.floor(i / 2)).padStart(2, '0')}:00Z`, version: 0 };
    }
    const seen: string[] = [];
    let after: string | null = null;
    let pages = 0;
    do {
      const r: { items: { id: string }[]; next: string | null } = await cmsRepository.listPage('article', { after });
      expect(r.items.length).toBeLessThanOrEqual(50);
      seen.push(...r.items.map((x) => x.id));
      after = r.next;
      pages++;
    } while (after);
    expect(pages).toBe(2);
    expect(new Set(seen).size).toBe(seen.length);
    expect(seen.length).toBe(90);
    const drafts = await cmsRepository.listPage('article', { status: 'draft' });
    expect(drafts.items.every((x) => x.status === 'draft' && x.kind === 'article')).toBe(true);
  });

  it('counts per status, deletes drafts, loads the manifest source', async () => {
    mockStore.reels = { a: { status: 'draft' }, b: { status: 'draft' }, c: { status: 'published' }, d: { status: 'needs_review' } };
    expect(await cmsRepository.counts('reel')).toEqual({ draft: 2, published: 1, needs_review: 1 });
    await cmsRepository.deleteDraft('reel', 'a');
    expect(mockStore.reels.a).toBeUndefined();
    mockStore.meta = { manifest: { packs: {} } };
    expect(await cmsRepository.loadManifest()).toEqual({ packs: {} });
  });
});
