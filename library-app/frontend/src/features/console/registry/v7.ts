import type { FeatureRow } from '../types';

/** Rows of lane V7. The lane owns this file. */
export const V7_ROWS: FeatureRow[] = [
  {
    id: 'reels', host: 'student', target: 'explore:reels', name: 'Reels', phase: 'V7', status: 'built',
    howToTry: 'Load sample data (it publishes 10 mock reels), open Reels: swipe the 10 cards, flip the quiz card, tap Learned and Save, open a book from a card, and tap Sound (off by default). Quiet hours show "Back tomorrow"; at most 3 sessions a day.'
  },
  {
    id: 'reels-cms', host: 'admin', target: 'admin:cms', name: 'Reels in Content and settings', phase: 'V7', status: 'partial',
    howToTry: 'Content and settings, Reel cards: edit a card by type, preview, publish. "Generate from book" (reelFromTitleContent) is written and tested but not yet mounted in the editor; ambient loops are uploaded by the seed, not the editor.'
  }
];
