import { describeSpec } from '../validate';
import { ContentSpec, ContentType } from '../types';
import { articleSpec, eventSpec, podcastSpec } from './posts';
import { clubSpec } from './club';
import { settingsSpec } from './settings';
import { topicSpec } from './topic';

export const SPECS: Record<ContentType, ContentSpec> = {
  club: clubSpec,
  topic: topicSpec,
  article: articleSpec,
  podcast: podcastSpec,
  event: eventSpec,
  settings: settingsSpec
} as Record<ContentType, ContentSpec>;

export const CONTENT_TYPES: ContentType[] = [
  'club', 'topic', 'article', 'podcast', 'event', 'titleContent', 'reel', 'roadmap', 'weeklyIssue', 'settings'
];

export const POST_TYPES: ContentType[] = ['article', 'podcast', 'event'];
export const isPostType = (t: ContentType) => POST_TYPES.includes(t);
export const collectionOf = (t: ContentType) => SPECS[t].collection;

export function describeSpecs(): Record<string, unknown> {
  return Object.fromEntries(CONTENT_TYPES.filter((t) => SPECS[t]).map((t) => [t, describeSpec(SPECS[t])]));
}
