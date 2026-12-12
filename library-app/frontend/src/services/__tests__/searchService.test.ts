import { calculateSimilarityScore, searchBooksBySimilarity } from '../searchService';
import { Book } from '../../types';

const mk = (id: string, title: string, author: string, category = 'General'): Book =>
  ({ id, title, author, category } as unknown as Book);

describe('calculateSimilarityScore', () => {
  it('is word-order independent', () => {
    expect(calculateSimilarityScore('data structures', 'Structures of Data')).toBeGreaterThan(0.8);
  });
  it('tolerates typos but rejects unrelated words', () => {
    expect(calculateSimilarityScore('algoritm', 'Algorithms')).toBeGreaterThanOrEqual(0.35);
    expect(calculateSimilarityScore('banana', 'Algorithms')).toBeLessThan(0.35);
  });
});

describe('searchBooksBySimilarity', () => {
  const books = [
    mk('1', 'Cooking Basics', 'Knuth Donald'),
    mk('2', 'Knuth Algorithms', 'Someone Else')
  ];
  it('empty query returns the input list unchanged', () => {
    expect(searchBooksBySimilarity(books, '   ')).toBe(books);
  });
  it('ranks a title match above an author-only match', () => {
    const r = searchBooksBySimilarity(books, 'knuth');
    expect(r.map((b) => b.id)).toEqual(['2', '1']);
  });
  it('filters out books below the threshold', () => {
    expect(searchBooksBySimilarity(books, 'zzzzqq')).toEqual([]);
  });
});
