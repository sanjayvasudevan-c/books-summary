import { ReelCardData } from './types';

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], rnd: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const clash = (a: ReelCardData, b: ReelCardData) =>
  (!!a.titleId && a.titleId === b.titleId) || a.topics.some((t) => b.topics.includes(t));

export interface SessionOpts {
  uid: string;
  dateKey: string;
  size: number;
  /** Ids the student has already seen; unseen cards are used first. */
  seen?: string[];
}

/**
 * One session: a shuffle seeded by date and uid, unseen cards first, and no two neighbours on the same title or topic.
 * When only clashing cards remain the clash is accepted rather than shortening the session.
 */
export function buildSession(cards: ReelCardData[], opts: SessionOpts): ReelCardData[] {
  const rnd = mulberry32(hashString(`${opts.uid}|${opts.dateKey}`));
  const seen = new Set(opts.seen ?? []);
  const fresh = shuffle(cards.filter((c) => !seen.has(c.id)), rnd);
  const old = shuffle(cards.filter((c) => seen.has(c.id)), rnd);
  // choose the set first (fresh before old), then order it so neighbours do not clash
  const chosen = [...fresh, ...old].slice(0, Math.max(opts.size, 0));
  const out: ReelCardData[] = [];
  const rest = [...chosen];
  while (rest.length > 0) {
    const prev = out[out.length - 1];
    let idx = prev ? rest.findIndex((c) => !clash(prev, c)) : 0;
    if (idx < 0) idx = 0;
    out.push(rest.splice(idx, 1)[0]);
  }
  return out;
}
