import { QuietHours } from './types';

const pad = (n: number) => String(n).padStart(2, '0');
/** Local calendar day, e.g. 2026-12-12. */
export const dateKey = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** ISO week key such as 2026-W50 (local time). */
export function weekKey(d: Date): string {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = t.getUTCFullYear();
  const week = Math.ceil(((t.getTime() - Date.UTC(y, 0, 1)) / 86400000 + 1) / 7);
  return `${y}-W${pad(week)}`;
}

const minutes = (hhmm: string): number | null => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  if (!m) return null;
  const h = Number(m[1]);
  const mm = Number(m[2]);
  return h > 23 || mm > 59 ? null : h * 60 + mm;
};

/** True inside the quiet window. The start is inclusive, the end exclusive; a window may wrap midnight. Bad config is never quiet. */
export function isQuietHour(now: Date, q: QuietHours): boolean {
  const s = minutes(q.start);
  const e = minutes(q.end);
  if (s === null || e === null || s === e) return false;
  const n = now.getHours() * 60 + now.getMinutes();
  return s < e ? n >= s && n < e : n >= s || n < e;
}

export interface SessionsToday { date: string; n: number }
export interface Gate { allowed: boolean; reason?: 'quiet' | 'limit'; left: number }

/** May the student start another session now? Quiet hours win; a counter of another day counts as zero. */
export function sessionGate(a: SessionsToday | undefined, now: Date, cfg: { sessionsPerDay: number; quiet: QuietHours }): Gate {
  const used = a && a.date === dateKey(now) ? a.n : 0;
  const left = Math.max(0, cfg.sessionsPerDay - used);
  if (isQuietHour(now, cfg.quiet)) return { allowed: false, reason: 'quiet', left };
  if (left === 0) return { allowed: false, reason: 'limit', left: 0 };
  return { allowed: true, left };
}
