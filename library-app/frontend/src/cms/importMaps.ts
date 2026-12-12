import { SPECS } from './specs';
import { ContentSpec, ContentType, FieldSpec, ValidationCtx } from './types';
import { validate } from './validate';
import { toCsv } from '../services/cms/csv';

export type ImportableType = Exclude<ContentType, 'settings'>;
export interface ImportColumn {
  csv: string;
  field: string;
  required: boolean;
  list?: 'pipe' | 'json';
  kind: FieldSpec['kind'];
}
export interface ImportMap {
  columns: ImportColumn[];
  template(): string;
}
export type ImportFormat = 'books-json' | 'register' | 'rows' | 'unknown';

const LISTY = new Set(['tags', 'topicRefs', 'titleRefs']);
const isPlainList = (f: FieldSpec) => f.kind === 'list' && f.of?.length === 1 && f.of[0].key === '';

function fieldsOf(spec: ContentSpec): FieldSpec[] {
  const seen = new Map<string, FieldSpec>(spec.fields.map((f) => [f.key, f]));
  for (const vs of Object.values(spec.variants ?? {})) for (const f of vs) if (!seen.has(f.key)) seen.set(f.key, { ...f, required: false });
  return [...seen.values()];
}

function sample(f: FieldSpec): string {
  if (f.kind === 'tags' || f.kind === 'topicRefs' || isPlainList(f)) return f.kind === 'topicRefs' ? 'linux|databases' : 'one|two';
  if (f.kind === 'titleRefs') return 'T1551|T0934';
  if (f.kind === 'list') return '[]';
  if (f.kind === 'number') return String(f.min ?? 1);
  if (f.kind === 'bool') return 'true';
  if (f.kind === 'select') return f.options?.[0] ?? '';
  if (f.kind === 'url' || f.kind === 'image' || f.kind === 'audio' || f.pattern === 'https') return 'https://example.com/x';
  if (f.pattern === 'slug') return 'sample-slug';
  if (f.pattern === 'isoweek') return '2027-W01';
  if (f.pattern === 'hhmm') return '09:00';
  if (f.kind === 'date' || f.pattern === 'iso') return '2027-01-15T10:00:00Z';
  return 'Sample text';
}

function buildMap(type: ImportableType): ImportMap {
  const spec = SPECS[type];
  const columns: ImportColumn[] = fieldsOf(spec).map((f) => ({
    csv: f.key,
    field: f.key,
    required: !!f.required,
    kind: f.kind,
    list: LISTY.has(f.kind) || isPlainList(f) ? 'pipe' : f.kind === 'list' ? 'json' : undefined
  }));
  return {
    columns,
    template: () => toCsv([Object.fromEntries(fieldsOf(spec).map((f) => [f.key, sample(f)]))], columns.map((c) => c.csv))
  };
}

export const IMPORT_MAPS = Object.fromEntries(
  (Object.keys(SPECS) as ContentType[]).filter((t) => t !== 'settings').map((t) => [t, buildMap(t as ImportableType)])
) as Record<ImportableType, ImportMap>;

export interface MapResult {
  docs: Record<string, any>[];
  errors: { row: number; message: string }[];
}

/** Typed docs from raw CSV-style rows (lists use '|', object lists use JSON). Mirrors the server's coerce_row. */
export function mapRows(type: ImportableType, raw: Record<string, unknown>[]): MapResult {
  const map = IMPORT_MAPS[type];
  const errors: MapResult['errors'] = [];
  const present = new Set(raw.flatMap((r) => Object.keys(r)));
  for (const c of map.columns) if (c.required && raw.length && !present.has(c.csv)) errors.push({ row: 0, message: `Missing column "${c.csv}"` });
  const byCsv = new Map(map.columns.map((c) => [c.csv, c]));
  const docs = raw.map((r, i) => {
    const doc: Record<string, any> = {};
    for (const [k, v] of Object.entries(r)) {
      if (v === undefined || v === null || (typeof v === 'string' && v.trim() === '')) continue;
      const c = byCsv.get(k);
      if (!c || typeof v !== 'string') {
        doc[k] = v;
      } else if (c.list === 'pipe') {
        doc[k] = v.split('|').map((x) => x.trim()).filter(Boolean);
      } else if (c.list === 'json') {
        try {
          doc[k] = JSON.parse(v);
        } catch {
          doc[k] = v;
          errors.push({ row: i + 1, message: `Column "${k}" is not valid JSON` });
        }
      } else if (c.kind === 'number') {
        const n = Number(v);
        doc[k] = v.trim() !== '' && Number.isFinite(n) ? n : v;
      } else if (c.kind === 'bool') {
        doc[k] = ['1', 'true', 'yes', 'y'].includes(v.trim().toLowerCase());
      } else {
        doc[k] = v;
      }
    }
    return doc;
  });
  return { docs, errors };
}

export interface RowIssue {
  row: number;
  field: string;
  code: string;
}

/** Client-side check table: same validators as the form and the server. Rows are 1-based. */
export function validateRows(type: ImportableType, docs: Record<string, any>[], ctx: ValidationCtx = {}): RowIssue[] {
  const spec = SPECS[type];
  const out: RowIssue[] = [];
  const seen = new Set<string>();
  docs.forEach((d, i) => {
    for (const is of validate(spec, d, ctx)) out.push({ row: i + 1, field: is.field, code: is.code });
    const key = spec.naturalKey !== 'id' ? d[spec.naturalKey] : undefined;
    if (typeof key === 'string' && key) {
      if (seen.has(key)) out.push({ row: i + 1, field: spec.naturalKey, code: 'duplicate' });
      seen.add(key);
    }
  });
  return out;
}

export function parseJsonFile(text: string): unknown {
  try {
    return JSON.parse(text.replace(/^﻿/, ''));
  } catch {
    throw new Error('This file is not valid JSON.');
  }
}

export function detectFormat(parsed: unknown): ImportFormat {
  if (Array.isArray(parsed)) {
    const first = parsed.find((x) => x && typeof x === 'object') as Record<string, unknown> | undefined;
    if (first && 'title_id' in first && 'verification' in first) return 'books-json';
    return first ? 'rows' : 'unknown';
  }
  if (parsed && typeof parsed === 'object') {
    const o = parsed as Record<string, unknown>;
    if (Array.isArray(o.titles) && Array.isArray(o.copies)) return 'register';
    if (Array.isArray(o.rows)) return 'rows';
  }
  return 'unknown';
}
