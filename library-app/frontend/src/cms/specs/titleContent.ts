import { ContentSpec, FieldSpec, Issue } from '../types';

const tags = (key: string, label: string, extra: Partial<FieldSpec> = {}): FieldSpec => ({ key, label, kind: 'tags', max: 120, ...extra });

export const titleContentSpec: ContentSpec = {
  type: 'titleContent', label: 'Book content', collection: 'titleContent', titleKey: 'titleId', naturalKey: 'titleId',
  fields: [
    { key: 'titleId', label: 'Title ID', kind: 'text', required: true, refKind: 'title', max: 20 },
    { key: 'summary', label: 'Summary', kind: 'longtext', required: true, max: 4000 },
    { key: 'chapters', label: 'Chapters', kind: 'list', maxItems: 80, of: [{ key: '', label: 'Chapter', kind: 'text', max: 200 }] },
    tags('keyTopics', 'Key topics', { maxItems: 20 }),
    tags('prerequisites', 'Prerequisites', { maxItems: 10 }),
    { key: 'difficulty', label: 'Difficulty', kind: 'select', options: ['Beginner', 'Intermediate', 'Advanced'] },
    tags('subjectsServed', 'Subjects served', { maxItems: 12 }),
    { key: 'bestFor', label: 'Best for', kind: 'longtext', max: 600 },
    { key: 'hook', label: 'Hook', kind: 'text', max: 280 },
    tags('moodTags', 'Mood tags', { maxItems: 10 }),
    {
      key: 'hotspots', label: 'Hotspot concepts', kind: 'list', maxItems: 8,
      of: [
        { key: 'concept', label: 'Concept', kind: 'text', required: true, max: 300 },
        { key: 'angle', label: 'Angle', kind: 'text', max: 400 }
      ]
    },
    { key: 'facts', label: 'Facts', kind: 'list', maxItems: 8, of: [{ key: '', label: 'Fact', kind: 'text', max: 400 }] },
    { key: 'similar', label: 'Similar in library', kind: 'titleRefs', maxItems: 8 },
    { key: 'verification', label: 'Verification', kind: 'select', required: true, options: ['verified', 'partial', 'unverified'] },
    { key: 'editionNote', label: 'Edition note', kind: 'text', max: 600 },
    { key: 'sources', label: 'Sources', kind: 'list', maxItems: 8, of: [{ key: '', label: 'Source URL', kind: 'url' }] }
  ],
  extra(value): Issue[] {
    if (!Array.isArray(value.similar) || typeof value.titleId !== 'string') return [];
    const out: Issue[] = [];
    value.similar.forEach((s: unknown, i: number) => {
      if (s === value.titleId) out.push({ field: `similar.${i}`, code: 'bad_ref' });
    });
    return out;
  }
};
