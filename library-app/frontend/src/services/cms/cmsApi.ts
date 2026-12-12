import { apiFetch } from '../apiClient';
import { ContentType } from '../../cms/types';

export type Issue2 = [string, string];
export interface PublishResult {
  id: string;
  status: string;
  ok: boolean;
  issues: Issue2[];
  packs: { name: string; v: number; changed: boolean }[];
}
export interface ImportReport {
  created: string[];
  updated: string[];
  unchanged: string[];
  skipped: { key: string; reason: string }[];
  rejected: { row: number; key: string | null; issues: Issue2[] }[];
  published: string[];
  publishFailed: { key: string; issues: Issue2[] }[];
  [k: string]: unknown;
}
export interface PackStatus {
  packs: Record<string, { current?: { v: number; sha256: string; bytes: number; rows: number; publishedAt: string }; history: { v: number }[] }>;
  dirty: string[];
  configV?: number;
}

const post = <T>(path: string, body?: unknown) =>
  apiFetch<T>(`/v1/admin${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body ?? {}),
    timeoutMs: 60000
  });

const seg = encodeURIComponent;

export const cmsApi = {
  validateRemote: (type: ContentType, value: Record<string, unknown>, publishing = false) =>
    post<{ ok: boolean; issues: Issue2[] }>(`/content/${seg(type)}/validate`, { value, publishing }),
  publish: (type: ContentType, id: string, opts: { defer?: boolean } = {}) =>
    post<PublishResult>(`/content/${seg(type)}/${seg(id)}/publish${opts.defer ? '?defer=true' : ''}`),
  unpublish: (type: ContentType, id: string, opts: { defer?: boolean } = {}) =>
    post<PublishResult>(`/content/${seg(type)}/${seg(id)}/unpublish${opts.defer ? '?defer=true' : ''}`),
  approve: (type: ContentType, ids: string[]) => post<{ results: PublishResult[] }>(`/content/${seg(type)}/approve`, { ids }),
  importRows: (type: ContentType, rows: unknown[], mode: 'draft' | 'publish', format: 'rows' | 'csv' | 'books-json' = 'rows') =>
    post<ImportReport>(`/import/${seg(type)}`, { rows, mode, format }),
  registerImport: (titles: Record<string, unknown>[], copies: Record<string, unknown>[], apply: boolean, allowMissing = false) =>
    post<{ applied: boolean; summary: Record<string, number>; samples?: Record<string, string[]> }>('/import/register', {
      titles,
      copies,
      apply,
      allowMissing
    }),
  removeSamples: () => post<{ archived: number }>('/content/remove-samples'),
  runDue: () => post<{ results: PublishResult[] }>('/content/run-due'),
  packStatus: () => apiFetch<PackStatus>('/v1/admin/packs'),
  rollback: (name: string, toVersion?: number) => post<{ v: number }>(`/packs/${seg(name)}/rollback`, toVersion ? { toVersion } : {}),
  rebuild: (name: string) => post<{ v: number; changed: boolean }>(`/packs/${seg(name)}/rebuild`),
  publishPending: () => post<{ published: { name: string; v: number }[] }>('/packs/publish-pending'),
  saveSettings: (value: Record<string, unknown>) => post<{ configV: number }>('/settings', { value }),
  setTitleTopics: (titleId: string, add: string[], remove: string[]) =>
    post<{ topics: { slug: string; source: string }[] }>(`/titles/${seg(titleId)}/topics`, { add, remove }),
  setRole: (body: { email?: string; uid?: string; role: string; clubId?: string }) => post<Record<string, unknown>>('/roles', body)
};
