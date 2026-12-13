/** One published reel card (a row of the `reels` pack; the same fields as the CMS reel spec). */
export type ReelType = 'hook' | 'fact' | 'concept' | 'quiz' | 'stat' | 'analogy' | 'myth' | 'where' | 'roadmap' | 'club';

export interface ReelCardData {
  id: string;
  type: ReelType;
  layout?: 'gradient' | 'cover' | 'split' | 'stat';
  palette?: string;
  headline: string;
  body?: string;
  bullets?: string[];
  titleId?: string;
  ctaKind?: 'title' | 'stage' | 'post' | 'issue' | 'url';
  ctaId?: string;
  sourceNote?: string;
  sourceUrl?: string;
  topics: string[];
  ambient?: string;
  durationHintSec?: number;
  front?: string;
  back?: string;
  statValue?: string;
  statUnit?: string;
  statCaption?: string;
  myth?: string;
  fact?: string;
  sample?: boolean;
}

export interface QuietHours { start: string; end: string }
export interface ReelLimits { sessionSize: number; sessionsPerDay: number; quiet: QuietHours }
export const DEFAULT_LIMITS: ReelLimits = { sessionSize: 10, sessionsPerDay: 3, quiet: { start: '22:00', end: '07:00' } };
