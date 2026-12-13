import { apiFetch } from '../../services/apiClient';

export const SAMPLE_STEPS = ['accounts', 'catalog', 'placement', 'summaries', 'topics', 'content', 'packs', 'loans'] as const;
export type JobName = 'morning' | 'nightly' | 'publish-due';

export interface Probe {
  ok: boolean;
  detail: unknown;
}
export interface DevHealth {
  appEnv: string;
  project: string;
  firestore: Probe;
  auth: Probe;
  packs: Probe;
  rules: { version: string | null; sha256: string; source: string };
}

const LONG = 600000; // the catalog step reads a 22,840-copy register

export const consoleApi = {
  devHealth: () => apiFetch<DevHealth>('/v1/dev/health'),
  loadStep: (name: string) => apiFetch<{ step: string; result: Record<string, unknown> }>(`/v1/dev/samples/step/${name}`, { method: 'POST', timeoutMs: LONG }),
  clearSamples: () => apiFetch<Record<string, number>>('/v1/dev/samples/clear', { method: 'POST', timeoutMs: LONG }),
  runJob: (name: JobName) => apiFetch<Record<string, unknown>>(`/v1/dev/jobs/${name}`, { method: 'POST', timeoutMs: LONG })
};
