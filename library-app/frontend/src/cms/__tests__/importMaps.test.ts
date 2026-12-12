import { IMPORT_MAPS, ImportableType, detectFormat, mapRows, parseJsonFile, validateRows } from '../importMaps';
import { parseCsv } from '../../services/cms/csv';

const TYPES = Object.keys(IMPORT_MAPS) as ImportableType[];

describe('importMaps', () => {
  it('covers every content type except settings', () => {
    expect(TYPES.sort()).toEqual(['article', 'club', 'event', 'podcast', 'reel', 'roadmap', 'titleContent', 'topic', 'weeklyIssue']);
  });

  it.each(TYPES)('the %s template round-trips through parseCsv and mapRows with zero errors', async (type) => {
    const { rows, errors } = await parseCsv(IMPORT_MAPS[type].template());
    expect(errors).toEqual([]);
    expect(rows).toHaveLength(1);
    const res = mapRows(type, rows);
    expect(res.errors).toEqual([]);
    expect(res.docs).toHaveLength(1);
  });

  it('maps pipe lists, numbers, bools and JSON lists; drops empty cells', () => {
    const r = mapRows('article', [{ clubId: 'tech', title: 'T', excerpt: 'e', body: 'b', topics: 'a| b |', linkedTitleIds: '', coverUrl: '' }]);
    expect(r.errors).toEqual([]);
    expect(r.docs[0]).toEqual({ clubId: 'tech', title: 'T', excerpt: 'e', body: 'b', topics: ['a', 'b'] });
    const p = mapRows('podcast', [{ clubId: 'c', title: 't', excerpt: 'e', audioUrl: 'https://x.y', durationMin: '12', topics: 'a' }]);
    expect(p.docs[0].durationMin).toBe(12);
    const rm = mapRows('roadmap', [{ slug: 'r', title: 't', domain: 'd', summary: 's', stages: '[{"id":"s1","title":"One"}]' }]);
    expect(rm.errors).toEqual([]);
    expect(rm.docs[0].stages).toEqual([{ id: 's1', title: 'One' }]);
  });

  it('JSON list cells that do not parse give a message naming the row and column', () => {
    const r = mapRows('roadmap', [{ slug: 'r', title: 't', domain: 'd', summary: 's', stages: '[oops' }]);
    expect(r.errors).toEqual([{ row: 1, message: 'Column "stages" is not valid JSON' }]);
    expect(r.docs[0].stages).toBe('[oops');
  });

  it('a missing required column is named', () => {
    const r = mapRows('topic', [{ slug: 'x' }]);
    expect(r.errors).toContainEqual({ row: 0, message: 'Missing column "name"' });
  });

  it('validateRows uses the shared validators, 1-based, and flags duplicate natural keys', () => {
    const { docs } = mapRows('topic', [
      { slug: 'ok', name: 'Fine' },
      { slug: 'Bad Slug', name: 'x' },
      { slug: 'ok', name: 'dup' }
    ]);
    const issues = validateRows('topic', docs);
    expect(issues).toContainEqual({ row: 2, field: 'slug', code: 'bad_slug' });
    expect(issues).toContainEqual({ row: 3, field: 'slug', code: 'duplicate' });
    expect(issues.find((i) => i.row === 1)).toBeUndefined();
  });

  it('detects books.json, the register layout, plain rows, and rejects non-JSON', () => {
    expect(detectFormat([{ title_id: 'T1', verification: 'verified' }])).toBe('books-json');
    expect(detectFormat({ titles: [], copies: [] })).toBe('register');
    expect(detectFormat([{ slug: 'a' }])).toBe('rows');
    expect(detectFormat({ rows: [] })).toBe('rows');
    expect(detectFormat('x')).toBe('unknown');
    expect(detectFormat([])).toBe('unknown');
    expect(parseJsonFile('﻿[1]')).toEqual([1]);
    expect(() => parseJsonFile('nope')).toThrow(/not valid JSON/);
  });
});
