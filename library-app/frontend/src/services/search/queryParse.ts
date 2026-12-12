export type ExactQuery =
  | { kind: 'titleId'; value: string }
  | { kind: 'accNo'; value: number }
  | { kind: 'callNo'; value: string }
  | { kind: 'text'; value: string };

/** Detects exact-lookup patterns (Title_ID, accession number, call number); anything else is free text. */
export function parseQuery(raw: string): ExactQuery {
  const q = raw.trim();
  if (/^T\d{3,5}$/i.test(q)) return { kind: 'titleId', value: q.toUpperCase() };
  const acc = /^(?:LIB1:)?ACC-?(\d{1,6})$/i.exec(q);
  if (acc) return { kind: 'accNo', value: Number(acc[1]) };
  if (/^\d{1,3}\.\d+[a-z]?$/i.test(q)) return { kind: 'callNo', value: q };
  return { kind: 'text', value: q };
}
