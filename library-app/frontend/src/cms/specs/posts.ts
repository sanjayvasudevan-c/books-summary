import { ContentSpec, FieldSpec, Issue } from '../types';
import { parseIso } from '../validate';

const club: FieldSpec = { key: 'clubId', label: 'Club', kind: 'text', required: true, refKind: 'club', max: 80 };
const title: FieldSpec = { key: 'title', label: 'Title', kind: 'text', required: true, max: 120 };
const excerpt = (required: boolean): FieldSpec => ({ key: 'excerpt', label: 'Excerpt', kind: 'longtext', required, max: 280 });
const topics: FieldSpec = { key: 'topics', label: 'Topics', kind: 'topicRefs', minItems: 1 };
const linked: FieldSpec = { key: 'linkedTitleIds', label: 'Linked books', kind: 'titleRefs' };

export const articleSpec: ContentSpec = {
  type: 'article', label: 'Article', collection: 'posts', titleKey: 'title', naturalKey: 'id',
  fields: [
    club, title, excerpt(true),
    { key: 'body', label: 'Body (mini-markdown)', kind: 'markdown', required: true, max: 20000 },
    topics, linked,
    { key: 'linkedRoadmapIds', label: 'Linked roadmaps', kind: 'tags' },
    { key: 'coverUrl', label: 'Cover image', kind: 'image' }
  ]
};

export const podcastSpec: ContentSpec = {
  type: 'podcast', label: 'Podcast episode', collection: 'posts', titleKey: 'title', naturalKey: 'id',
  fields: [
    club, title, excerpt(true),
    { key: 'showNotes', label: 'Show notes (mini-markdown)', kind: 'markdown', max: 20000 },
    { key: 'audioUrl', label: 'Listen link (Spotify, YouTube, SoundCloud, Apple or any https)', kind: 'url', required: true },
    { key: 'durationMin', label: 'Duration (minutes)', kind: 'number', min: 1, max: 600 },
    topics, linked
  ]
};

export const eventSpec: ContentSpec = {
  type: 'event', label: 'Event', collection: 'posts', titleKey: 'title', naturalKey: 'id',
  fields: [
    club, title, excerpt(false),
    { key: 'eventAt', label: 'Date and time', kind: 'date', required: true },
    { key: 'venue', label: 'Venue', kind: 'text', max: 120 },
    { key: 'linkUrl', label: 'Link', kind: 'url' },
    { key: 'topics', label: 'Topics', kind: 'topicRefs' },
    linked
  ],
  extra(value, ctx): Issue[] {
    if (!ctx.publishing || !ctx.now || typeof value.eventAt !== 'string') return [];
    const at = parseIso(value.eventAt);
    const now = parseIso(ctx.now);
    return at !== null && now !== null && at < now ? [{ field: 'eventAt', code: 'past_date' }] : [];
  }
};
