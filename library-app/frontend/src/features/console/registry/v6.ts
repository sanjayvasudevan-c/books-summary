import type { FeatureRow } from '../types';

/** Rows of lane V6. The lane owns this file: flip status and add target when the screen exists. */
export const V6_ROWS: FeatureRow[] = [
  { id: 'clubs', host: 'student', target: 'explore:clubs', name: 'Clubs', phase: 'V6', status: 'built',
    howToTry: 'Load sample data, open Clubs, tap CIT Tech Circle: description, links, articles, podcast episodes and upcoming events. Published packs only.' },
  { id: 'club-page', host: 'student', target: 'explore:club', name: 'Club page', phase: 'V6', status: 'built',
    howToTry: 'Opened from Clubs. Without a club it shows the club list. Publish a new article as club@college.edu and it shows here after the hub pack rebuilds.' },
  { id: 'articles', host: 'student', target: 'explore:article', name: 'Articles', phase: 'V6', status: 'built',
    howToTry: 'Lists every published article (4 samples, 400 to 700 words each). Open one to read it with headings, lists and code, then tap a linked book.' },
  { id: 'podcast-episodes', host: 'student', target: 'explore:episode', name: 'Podcast episodes', phase: 'V6', status: 'built',
    howToTry: 'Lists the 2 sample episodes. Open one: notes plus a "Listen on ..." link to an external site (no audio is hosted here).' },
  { id: 'events', host: 'student', target: 'explore:events', name: 'Events', phase: 'V6', status: 'built',
    howToTry: 'Upcoming events soonest first, then past ones. 2 sample events with venue and link.' },
  { id: 'tech-weekly', host: 'student', target: 'explore:techweekly', name: 'Tech Weekly', phase: 'V6', status: 'built',
    howToTry: 'Open Tech Weekly: the latest published issue (sample 2026-W50: 5 reads and 5 repositories, each with a 2-line note) and an archive list of earlier weeks.' },
  { id: 'tech-weekly-editor', host: 'admin', target: 'admin:cms', name: 'Tech Weekly editor', phase: 'V6', status: 'built',
    howToTry: 'As admin: Content and settings > Tech Weekly editor > "Draft this week" (offline fixture sources, never published by itself). Add candidates to the issue, edit notes, reorder, save, then Publish; open Tech Weekly as a student.' }
];
