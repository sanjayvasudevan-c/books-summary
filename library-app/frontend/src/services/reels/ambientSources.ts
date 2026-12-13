import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../config/firebase';

export interface AmbientTrack { id: string; label?: string; url?: string; path?: string }

let cache: AmbientTrack[] | null = null;

/** The registered loops (config/ambient, one read on the first unmute, then kept for the app run). */
export async function loadAmbientTracks(): Promise<AmbientTrack[]> {
  if (cache) return cache;
  const snap = await getDoc(doc(db, 'config', 'ambient'));
  const tracks = snap.exists() ? ((snap.data() as { tracks?: AmbientTrack[] }).tracks ?? []) : [];
  cache = tracks.filter((t) => t && typeof t.id === 'string');
  return cache;
}

/** Registered track id to an https URL. The admin API stores a resolved `url` for Storage paths, so no Storage SDK is needed here. */
export async function resolveAmbientSource(trackId: string): Promise<string | null> {
  try {
    const t = (await loadAmbientTracks()).find((x) => x.id === trackId) ?? null;
    return t?.url ?? null;
  } catch {
    return null;
  }
}
export function resetAmbientForTests(): void {
  cache = null;
}
