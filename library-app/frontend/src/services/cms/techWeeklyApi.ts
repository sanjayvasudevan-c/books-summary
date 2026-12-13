import { apiFetch } from '../apiClient';

export interface DraftResult {
  week: string;
  status: 'created' | 'updated' | 'skipped';
  candidates: number;
  reason?: string;
}

/** Refreshes the candidates of this week's draft issue (offline fixture sources unless the server sets TECH_WEEKLY_LIVE=1). Never publishes. */
export const techWeeklyApi = {
  draftThisWeek: () =>
    apiFetch<DraftResult>('/v1/admin/tech-weekly/draft', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}', timeoutMs: 60000 })
};
