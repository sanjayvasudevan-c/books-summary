/** Pure helpers of the Tech Weekly editor (candidates to issue). */
export interface Candidate {
  kind: 'news' | 'repo';
  title: string;
  url: string;
  source: string;
  note: string;
  topics: string[];
  linkedTitleIds: string[];
  score?: number;
  stars?: number;
  language?: string;
  license?: string;
}
export type IssueItem = Record<string, any> & { kind: 'news' | 'repo'; title: string; url: string; source: string; note: string };

export const MAX_ITEMS = 12;
export const MIN_ITEMS = 5;

/** Candidate (job output) to an issue item (CMS spec shape: repo facts are repoStars/repoLanguage/repoLicense). */
export function candidateToItem(c: Candidate): IssueItem {
  const item: IssueItem = {
    kind: c.kind, title: c.title, url: c.url, source: c.source, note: c.note,
    topics: c.topics ?? [], linkedTitleIds: c.linkedTitleIds ?? []
  };
  if (c.kind === 'repo') {
    if (typeof c.stars === 'number') item.repoStars = c.stars;
    if (c.language) item.repoLanguage = c.language;
    if (c.license) item.repoLicense = c.license;
  }
  return item;
}

const canon = (u: string) => u.replace(/#.*$/, '').replace(/\/+$/, '').toLowerCase();
export const isInIssue = (items: IssueItem[], c: Pick<Candidate, 'url'>) => items.some((i) => canon(i.url) === canon(c.url));

/** Adds a candidate unless it is already there or the issue is full; returns the same array when nothing changes. */
export function addCandidate(items: IssueItem[], c: Candidate): IssueItem[] {
  if (items.length >= MAX_ITEMS || isInIssue(items, c)) return items;
  return [...items, candidateToItem(c)];
}

export function moveItem(items: IssueItem[], from: number, to: number): IssueItem[] {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) return items;
  const next = items.slice();
  const [it] = next.splice(from, 1);
  next.splice(to, 0, it);
  return next;
}

export const removeItem = (items: IssueItem[], i: number): IssueItem[] => items.filter((_, k) => k !== i);
export const setNote = (items: IssueItem[], i: number, note: string): IssueItem[] => items.map((it, k) => (k === i ? { ...it, note: note.slice(0, 240) } : it));

/** Manual item (URL, title, note) typed by the editor. */
export function manualItem(title: string, url: string, note: string, kind: 'news' | 'repo' = 'news'): IssueItem {
  let source = 'Manual';
  const m = /^https:\/\/(?:www\.)?([^/]+)/i.exec(url.trim());
  if (m) source = m[1];
  return { kind, title: title.trim().slice(0, 140), url: url.trim(), source: source.slice(0, 60), note: note.trim().slice(0, 240), topics: [], linkedTitleIds: [] };
}

/** The fields the form edits plus the job's candidates; system keys are carried over by cmsRepository.saveDraft. */
export function issueValue(doc: Record<string, any>, items: IssueItem[], title: string, intro: string): Record<string, unknown> {
  return { ...doc, week: doc.week ?? doc.id, title, intro, items };
}
