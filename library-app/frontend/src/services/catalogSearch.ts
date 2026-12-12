export interface Searchable {
  title: string;
  authors: string[];
  departments: string[];
  callNo?: string;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9.\s]/g, ' ').replace(/\s+/g, ' ').trim();

function score(item: Searchable, tokens: string[], text: string, titleN: string): number {
  let total = 0;
  const titleWords = titleN.split(' ');
  for (const t of tokens) {
    if (titleN.startsWith(t)) total += 6;
    else if (titleWords.some((w) => w.startsWith(t))) total += 4;
    else if (text.includes(t)) total += 1;
    else return 0; // every token must match somewhere
  }
  if (titleN.startsWith(tokens.join(' '))) total += 5;
  return total;
}

/** Token-AND search over title, authors, departments and call number; ranked, stable, paged by `limit`. */
export function searchItems<T extends Searchable>(items: T[], query: string, limit = 50, dept?: string): T[] {
  const pool = dept ? items.filter((i) => i.departments.includes(dept)) : items;
  const tokens = norm(query).split(' ').filter(Boolean);
  if (tokens.length === 0) {
    return [...pool].sort((a, b) => a.title.localeCompare(b.title)).slice(0, limit);
  }
  const scored: { item: T; s: number; i: number }[] = [];
  pool.forEach((item, i) => {
    const titleN = norm(item.title);
    const text = norm(`${item.title} ${item.authors.join(' ')} ${item.departments.join(' ')} ${item.callNo ?? ''}`);
    const s = score(item, tokens, text, titleN);
    if (s > 0) scored.push({ item, s, i });
  });
  scored.sort((a, b) => b.s - a.s || a.i - b.i);
  return scored.slice(0, limit).map((x) => x.item);
}
