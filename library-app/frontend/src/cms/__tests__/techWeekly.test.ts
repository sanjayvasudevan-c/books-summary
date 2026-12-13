import { addCandidate, candidateToItem, isInIssue, manualItem, MAX_ITEMS, moveItem, removeItem, setNote, Candidate } from '../techWeekly';
import { validate } from '../validate';
import { SPECS } from '../specs';

const cand = (n: number, over: Partial<Candidate> = {}): Candidate => ({
  kind: 'news', title: `T${n}`, url: `https://example.org/${n}`, source: 'S', note: 'A note.', topics: [], linkedTitleIds: [], score: 5, ...over
});

it('maps repo facts to the spec field names', () => {
  expect(candidateToItem(cand(1, { kind: 'repo', stars: 40, language: 'Go', license: 'MIT' }))).toMatchObject({ kind: 'repo', repoStars: 40, repoLanguage: 'Go', repoLicense: 'MIT' });
  expect(candidateToItem(cand(2))).not.toHaveProperty('repoStars');
});

it('adds once, ignores a duplicate link and stops at the maximum', () => {
  let items = addCandidate([], cand(1));
  expect(addCandidate(items, cand(1, { url: 'https://EXAMPLE.org/1/' }))).toBe(items);
  expect(isInIssue(items, cand(1))).toBe(true);
  for (let i = 2; i < 30; i++) items = addCandidate(items, cand(i));
  expect(items).toHaveLength(MAX_ITEMS);
});

it('reorders, removes and limits notes to 240 characters', () => {
  const items = [1, 2, 3].map((n) => candidateToItem(cand(n)));
  expect(moveItem(items, 0, 2).map((i) => i.title)).toEqual(['T2', 'T3', 'T1']);
  expect(moveItem(items, 0, -1)).toBe(items);
  expect(removeItem(items, 1).map((i) => i.title)).toEqual(['T1', 'T3']);
  expect(setNote(items, 0, 'x'.repeat(400))[0].note).toHaveLength(240);
});

it('manual items take their source from the host', () => {
  expect(manualItem(' A ', ' https://www.example.org/a ', ' n ')).toMatchObject({ title: 'A', url: 'https://www.example.org/a', source: 'example.org', note: 'n' });
});

it('five or more valid items pass the issue spec, fewer do not', () => {
  const base = { week: '2026-W51', title: 'T', intro: '' };
  const five = [1, 2, 3, 4, 5].map((n) => candidateToItem(cand(n)));
  expect(validate(SPECS.weeklyIssue, { ...base, items: five }, { publishing: true })).toEqual([]);
  expect(validate(SPECS.weeklyIssue, { ...base, items: five.slice(0, 4) }, { publishing: true }).length).toBeGreaterThan(0);
});
