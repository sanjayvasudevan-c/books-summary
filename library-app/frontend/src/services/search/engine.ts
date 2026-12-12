import MiniSearch from 'minisearch';
import { CatalogIndex, CatalogTitle } from '../catalogRepository';
import { parseQuery } from './queryParse';

export interface SearchOptions {
  dept?: string;
  availableOnly?: boolean;
  limit?: number;
}

export interface SearchEngine {
  search(query: string, opts?: SearchOptions): CatalogTitle[];
}

const topicText = (t: CatalogTitle) => t.topics.map((s) => s.replace(/-/g, ' ')).join(' ');

/** On-device search over the catalog pack: exact lookups first, then prefix and typo tolerant text search. */
export function buildSearchEngine(catalog: CatalogIndex): SearchEngine {
  const ms = new MiniSearch<CatalogTitle>({
    idField: 'id',
    fields: ['title', 'authors', 'topicText', 'departments', 'callNo'],
    extractField: (t, f) => {
      if (f === 'topicText') return topicText(t);
      const v = (t as any)[f];
      return Array.isArray(v) ? v.join(' ') : (v ?? '');
    },
    searchOptions: { boost: { title: 3, topicText: 2, authors: 1.5 }, prefix: true, fuzzy: 0.2 }
  });
  ms.addAll(catalog.titles);

  return {
    search(query, opts = {}) {
      const limit = Math.min(opts.limit ?? 30, 100);
      const q = parseQuery(query);
      let hits: CatalogTitle[];
      if (q.kind === 'titleId') {
        const t = catalog.getTitle(q.value);
        hits = t ? [t] : [];
      } else if (q.kind === 'accNo') {
        hits = catalog.titles.filter((t) => t.acc0 === q.value);
      } else if (q.kind === 'callNo') {
        hits = catalog.titles.filter((t) => t.callNo?.startsWith(q.value));
      } else if (!q.value) {
        return [];
      } else {
        let r = ms.search(q.value, { combineWith: 'AND' });
        if (r.length === 0) r = ms.search(q.value, { combineWith: 'OR' });
        hits = r.map((x) => catalog.getTitle(x.id)).filter((t): t is CatalogTitle => !!t);
      }
      if (opts.dept) hits = hits.filter((t) => t.departments.includes(opts.dept!));
      if (opts.availableOnly) hits = hits.filter((t) => t.issuable > 0);
      return hits.slice(0, limit);
    }
  };
}
