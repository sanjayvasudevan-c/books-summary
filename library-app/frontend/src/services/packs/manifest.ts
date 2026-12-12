import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../config/firebase';

export interface PackEntry {
  v: number;
  url: string;
  sha256: string;
  bytes: number;
  rows: number;
  publishedAt: string;
}
export interface Manifest {
  packs: Record<string, PackEntry>;
}
export interface ManifestSource {
  get(): Promise<Manifest | null>;
}

/** One Firestore read: meta/manifest. */
export const firestoreManifestSource: ManifestSource = {
  async get() {
    const snap = await getDoc(doc(db, 'meta', 'manifest'));
    return snap.exists() ? (snap.data() as Manifest) : null;
  }
};
