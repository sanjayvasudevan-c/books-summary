import { RuleId } from './types';

export interface ReasonData {
  /** ISO timestamp (R1) */
  date?: string;
  /** siblings (R2) or placements (R3) */
  count?: number;
  callNo?: string;
  rangeFrom?: string;
  rangeTo?: string;
  bay?: number;
  neighbours?: { callNoClean: string; title: string }[];
  /** 0..1 (R6) */
  share?: number;
  dept?: string;
  shelfLabel?: string;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function shortDate(iso?: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

export const FULL_SUFFIX = ' (original row full)';

export function reasonFor(rule: RuleId, d: ReasonData, suffix = ''): string {
  let text: string;
  switch (rule) {
    case 'R1': {
      const when = shortDate(d.date);
      text = when ? `This copy was last shelved here (${when})` : 'This copy was last shelved here';
      break;
    }
    case 'R2':
      text = d.count === 1 ? '1 other copy of this title is here' : `${d.count ?? 0} other copies of this title are here`;
      break;
    case 'R3':
      text = d.count ? `This title is usually kept here (${d.count} placement${d.count === 1 ? '' : 's'})` : 'This title is usually kept here';
      break;
    case 'R4':
      text = `Call no ${d.callNo} is in range ${d.rangeFrom}-${d.rangeTo} (Bay ${d.bay})`;
      break;
    case 'R5': {
      const n = (d.neighbours ?? []).map((x) => `${x.callNoClean} ${x.title}`.trim());
      text = n.length > 1 ? `Next to ${n[0]} and ${n[1]}` : `Next to ${n[0] ?? 'nearby books'}`;
      break;
    }
    case 'R6':
      text = `${Math.round((d.share ?? 0) * 100)}% of ${d.dept} books here were placed in Bay ${d.bay}`;
      break;
    case 'R7':
      text = `Default section for ${d.dept ?? d.shelfLabel ?? 'this subject'}`;
      break;
    default:
      text = 'Nearest free space';
  }
  return text + suffix;
}
