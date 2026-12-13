import type { SearchKind } from '../kinds';

/** Search kinds of lane V7. The lane owns this file: reels are searchable by headline, body and topics; a tap opens the Reels pager. */
export const KINDS_V7: SearchKind[] = [
  { kind: 'reel', label: 'Reels', order: 50, open: (doc) => ({ route: 'reels', params: { reelId: doc.id } }) }
];
