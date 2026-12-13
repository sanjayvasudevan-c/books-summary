/**
 * "Generate from book" for the reel editor: prefills a draft card from a title's content (hook, hotspot concept or fact).
 * Pure functions, no network. The admin edits the draft; every limit below is the CMS reel spec, so a draft is valid as it stands.
 */
export interface BookContent {
  summary?: string;
  hook?: string;
  hotspots?: { concept?: string; angle?: string }[];
  facts?: string[];
}
export type DraftSource = 'hook' | 'hotspot' | 'fact';
export type ReelDraft = Record<string, unknown>;

const HEADLINE_MAX = 90;
const BODY_MAX = 220;

/** Cuts at a word boundary and ends with an ellipsis dot, never longer than max. */
export function clip(text: string, max: number): string {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const at = cut.lastIndexOf(' ');
  return `${(at > max * 0.5 ? cut.slice(0, at) : cut).replace(/[\s,;:.-]+$/, '')}.`;
}

const firstSentence = (s: string): string => (/^.*?[.!?](?=\s|$)/.exec(s.trim())?.[0] ?? s).trim();
const nonEmpty = (s: unknown): s is string => typeof s === 'string' && s.trim() !== '';

/** Sources that this book can feed, in the order the generator prefers them. */
export function availableSources(c: BookContent): DraftSource[] {
  const out: DraftSource[] = [];
  if (nonEmpty(c.hook)) out.push('hook');
  if ((c.hotspots ?? []).some((h) => nonEmpty(h.concept))) out.push('hotspot');
  if ((c.facts ?? []).some(nonEmpty)) out.push('fact');
  return out;
}

export interface DraftOpts {
  source?: DraftSource;
  /** Which hotspot or fact (default the first). */
  index?: number;
  /** Topic slugs of the book (from the catalog); the spec needs at least one, so an empty list leaves the field for the admin. */
  topics?: string[];
}

/** One draft card for a book, or null when the book has nothing for the chosen source. */
export function reelFromBook(titleId: string, c: BookContent, opts: DraftOpts = {}): ReelDraft | null {
  const source = opts.source ?? availableSources(c)[0];
  if (!source) return null;
  const i = opts.index ?? 0;
  const base = { titleId, ctaKind: 'title', ctaId: titleId, topics: opts.topics ?? [], sourceNote: 'Generated from the library summary, edit before publishing' };
  if (source === 'hook' && nonEmpty(c.hook)) {
    return { ...base, type: 'hook', layout: 'gradient', headline: clip(c.hook, HEADLINE_MAX), ...(nonEmpty(c.summary) ? { body: clip(firstSentence(c.summary), BODY_MAX) } : {}) };
  }
  if (source === 'hotspot') {
    const spots = (c.hotspots ?? []).filter((h) => nonEmpty(h.concept));
    const h = spots[i];
    if (!h) return null;
    return { ...base, type: 'analogy', layout: 'gradient', headline: clip(h.concept as string, HEADLINE_MAX), ...(nonEmpty(h.angle) ? { body: clip(h.angle, BODY_MAX) } : {}) };
  }
  if (source === 'fact') {
    const f = (c.facts ?? []).filter(nonEmpty)[i];
    if (!f) return null;
    // A fact card needs a source: the book itself counts (titleId), so no link is required.
    return { ...base, type: 'fact', layout: 'gradient', headline: clip(firstSentence(f), HEADLINE_MAX), body: clip(f, BODY_MAX) };
  }
  return null;
}

/** "Generate drafts from N books": one draft per selected book (hook first, then hotspot, then fact). Books with nothing are skipped. */
export function draftsFromBooks(books: { titleId: string; content: BookContent; topics?: string[] }[]): ReelDraft[] {
  return books.flatMap((b) => {
    const d = reelFromBook(b.titleId, b.content, { topics: b.topics });
    return d ? [d] : [];
  });
}
