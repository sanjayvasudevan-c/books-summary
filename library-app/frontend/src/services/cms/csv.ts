export interface ParsedCsv {
  rows: Record<string, string>[];
  errors: string[];
}

/** CSV text to rows. BOM stripped, headers trimmed, blank lines skipped, delimiter autodetected, duplicate headers reported. */
export async function parseCsv(text: string): Promise<ParsedCsv> {
  // loaded on first use (same lazy-require pattern as expo-file-system elsewhere), so it stays off the startup path
  const mod = require('papaparse') as typeof import('papaparse');
  const Papa = (mod as { default?: typeof mod }).default ?? mod;
  const res = Papa.parse<string[]>(text.replace(/^﻿/, ''), { header: false, skipEmptyLines: 'greedy' });
  const errors = res.errors.map((e) => `Row ${(e.row ?? 0) + 1}: ${e.message}`);
  const [head, ...body] = res.data;
  if (!head) return { rows: [], errors };
  const header = head.map((h) => String(h ?? '').trim());
  const seen = new Set<string>();
  for (const h of header) {
    if (h && seen.has(h)) errors.push(`Duplicate column: ${h}`);
    seen.add(h);
  }
  const rows = body.map((cells) => {
    const r: Record<string, string> = {};
    header.forEach((h, i) => {
      if (h && !(h in r)) r[h] = String(cells[i] ?? '').trim();
    });
    return r;
  });
  return { rows, errors };
}

const cell = (v: unknown) => {
  const s = v === undefined || v === null ? '' : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function toCsv(rows: Record<string, unknown>[], columns: string[]): string {
  return [columns.join(','), ...rows.map((r) => columns.map((c) => cell(r[c])).join(','))].join('\r\n') + '\r\n';
}
