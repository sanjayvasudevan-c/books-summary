import {
  collection,
  deleteDoc,
  doc,
  documentId,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  startAfter,
  where,
  QueryConstraint
} from 'firebase/firestore';
import { db } from '../../config/firebase';
import { SPECS, isPostType } from '../../cms/specs';
import { ContentType } from '../../cms/types';
import { Manifest, firestoreManifestSource } from '../packs/manifest';

export type CmsStatus = 'draft' | 'published' | 'archived' | 'needs_review';
export interface CmsDoc {
  id: string;
  status: CmsStatus;
  isMock?: boolean;
  version: number;
  updatedAt: string;
  publishedAt?: string;
  publishAt?: string;
  [k: string]: unknown;
}
export interface PageOpts {
  status?: CmsStatus;
  after?: string | null;
  limit?: number;
  /** Club owners must filter by their club: the rules only let them read their own club's posts. */
  clubId?: string | null;
}
export const PAGE_SIZE = 50;

/** Keys the server owns: a client write must carry them over unchanged (the rules reject anything else). */
const SYSTEM_KEYS = [
  'status', 'version', 'isMock', 'kind', 'importedFrom', 'importedAt', 'createdAt', 'createdBy',
  'publishedAt', 'publishedBy', 'unpublishedAt', 'archivedAt', 'scheduleError'
];

const idCache = new Map<string, string[]>();
const colOf = (type: ContentType) => SPECS[type].collection;
const nowIso = () => new Date().toISOString();

function toDoc(id: string, data: Record<string, unknown>): CmsDoc {
  return { ...data, id } as CmsDoc;
}

export const cmsRepository = {
  async listPage(type: ContentType, opts: PageOpts = {}): Promise<{ items: CmsDoc[]; next: string | null }> {
    const size = Math.min(opts.limit ?? PAGE_SIZE, PAGE_SIZE);
    const cs: QueryConstraint[] = [];
    if (isPostType(type)) cs.push(where('kind', '==', type));
    if (opts.clubId) cs.push(where('clubId', '==', opts.clubId));
    if (opts.status) cs.push(where('status', '==', opts.status));
    cs.push(orderBy('updatedAt', 'desc'), orderBy(documentId(), 'desc'));
    if (opts.after) {
      const i = opts.after.lastIndexOf('|');
      cs.push(startAfter(opts.after.slice(0, i), opts.after.slice(i + 1)));
    }
    cs.push(limit(size + 1));
    const snap = await getDocs(query(collection(db, colOf(type)), ...cs));
    const all = snap.docs.map((d) => toDoc(d.id, d.data()));
    const items = all.slice(0, size);
    const last = items[items.length - 1];
    return { items, next: all.length > size && last ? `${last.updatedAt}|${last.id}` : null };
  },

  async getDoc(type: ContentType, id: string): Promise<CmsDoc | null> {
    const snap = await getDoc(doc(db, colOf(type), id));
    return snap.exists() ? toDoc(snap.id, snap.data()) : null;
  },

  /**
   * Create a draft or update an existing doc. Status and version are never changed from here: a new doc is
   * written as draft/version 0 and an update carries the stored system fields over. Publishing is the server's job.
   */
  async saveDraft(type: ContentType, id: string | null, value: Record<string, unknown>, actor: { uid: string }): Promise<CmsDoc> {
    const spec = SPECS[type];
    const col = colOf(type);
    let docId = id;
    if (!docId) {
      const nk = value[spec.naturalKey];
      docId = spec.naturalKey !== 'id' && typeof nk === 'string' && nk ? nk : doc(collection(db, col)).id;
    }
    const ref = doc(db, col, docId);
    const existing = (await getDoc(ref)).data() as Record<string, unknown> | undefined;
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) if (!SYSTEM_KEYS.includes(k) && k !== 'id' && v !== undefined) clean[k] = v;
    const system: Record<string, unknown> = {};
    for (const k of SYSTEM_KEYS) if (existing && existing[k] !== undefined) system[k] = existing[k];
    const stamp = nowIso();
    const next: Record<string, unknown> = existing
      ? { ...system, ...clean, updatedAt: stamp, updatedBy: actor.uid }
      : { ...clean, status: 'draft', version: 0, isMock: false, createdAt: stamp, createdBy: actor.uid, updatedAt: stamp, updatedBy: actor.uid };
    if (!existing && isPostType(type)) next.kind = type;
    await setDoc(ref, next);
    return toDoc(docId, next);
  },

  /** Only drafts and needs_review docs can be deleted (rules enforce it too). */
  async deleteDraft(type: ContentType, id: string): Promise<void> {
    await deleteDoc(doc(db, colOf(type), id));
  },

  async counts(type: ContentType): Promise<Record<'draft' | 'published' | 'needs_review', number>> {
    const base = (status: CmsStatus) => {
      const cs: QueryConstraint[] = [where('status', '==', status)];
      if (isPostType(type)) cs.push(where('kind', '==', type));
      return getCountFromServer(query(collection(db, colOf(type)), ...cs));
    };
    const [draft, published, review] = await Promise.all([base('draft'), base('published'), base('needs_review')]);
    return { draft: draft.data().count, published: published.data().count, needs_review: review.data().count };
  },

  /** Every doc id of a small collection (topics, clubs), read once per app session for reference checks and suggestions. */
  async allIds(col: 'topics' | 'clubs'): Promise<string[]> {
    const hit = idCache.get(col);
    if (hit) return hit;
    const snap = await getDocs(query(collection(db, col)));
    const ids = snap.docs.map((d) => d.id).sort();
    idCache.set(col, ids);
    return ids;
  },

  forgetIds(): void {
    idCache.clear();
  },

  async loadManifest(): Promise<Manifest | null> {
    return firestoreManifestSource.get();
  }
};
