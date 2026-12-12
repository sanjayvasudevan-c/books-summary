import { describeSpec } from '../validate';
import { ContentSpec, ContentType } from '../types';
import { articleSpec, eventSpec, podcastSpec } from './posts';
import { clubSpec } from './club';
import { reelSpec } from './reel';
import { roadmapSpec } from './roadmap';
import { settingsSpec } from './settings';
import { titleContentSpec } from './titleContent';
import { weeklyIssueSpec } from './weeklyIssue';
import { topicSpec } from './topic';

export const SPECS: Record<ContentType, ContentSpec> = {
  club: clubSpec,
  topic: topicSpec,
  article: articleSpec,
  podcast: podcastSpec,
  event: eventSpec,
  titleContent: titleContentSpec,
  reel: reelSpec,
  roadmap: roadmapSpec,
  weeklyIssue: weeklyIssueSpec,
  settings: settingsSpec
};

export const CONTENT_TYPES: ContentType[] = [
  'club', 'topic', 'article', 'podcast', 'event', 'titleContent', 'reel', 'roadmap', 'weeklyIssue', 'settings'
];

export const POST_TYPES: ContentType[] = ['article', 'podcast', 'event'];
export const isPostType = (t: ContentType) => POST_TYPES.includes(t);
export const collectionOf = (t: ContentType) => SPECS[t].collection;

export function describeSpecs(): Record<string, unknown> {
  return Object.fromEntries(CONTENT_TYPES.map((t) => [t, describeSpec(SPECS[t])]));
}
