import type { FeatureRow } from '../types';

/** Rows of lane V8. The lane owns this file: flip status and add target when the screen exists. */
export const V8_ROWS: FeatureRow[] = [
  { id: 'roadmaps', host: 'student', target: 'explore:roadmaps', name: 'Roadmaps', phase: 'V8', status: 'built',
    howToTry: 'Load sample data and publish pending, run the nightly job, then open a roadmap: books with live availability, coverage notes, free guides for gaps, mark stages done, add your own stage (max 5). Admin: Content, Insights shows gaps.' },
  { id: 'book-requests', host: 'student', target: 'explore:requests', name: 'Book requests', phase: 'V8', status: 'built',
    howToTry: 'Request a book (or use Request a book on a gap stage), vote on others as the second student, then as admin set a status in Content, Book requests and Insights.' }
];
