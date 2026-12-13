import type { SearchKind } from '../kinds';

/** Search kinds of lane V8. The lane owns this file. A stage result opens its roadmap in the Roadmaps screen. */
export const KINDS_V8: SearchKind[] = [
  {
    kind: 'stage',
    label: 'Roadmap stages',
    order: 30,
    open: (doc) => ({ route: 'roadmaps', params: { id: doc.parent ?? doc.id.split('/')[0] } })
  }
];
