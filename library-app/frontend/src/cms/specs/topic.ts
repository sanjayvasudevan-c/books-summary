import { ContentSpec } from '../types';

export const topicSpec: ContentSpec = {
  type: 'topic', label: 'Topic', collection: 'topics', titleKey: 'name', naturalKey: 'slug',
  fields: [
    { key: 'slug', label: 'Slug', kind: 'text', required: true, pattern: 'slug', max: 60 },
    { key: 'name', label: 'Name', kind: 'text', required: true, max: 60 },
    { key: 'aliases', label: 'Aliases', kind: 'tags', maxItems: 12 },
    { key: 'parent', label: 'Parent topic (slug)', kind: 'text', pattern: 'slug', max: 60 },
    { key: 'ddcPrefixes', label: 'Call-number prefixes', kind: 'tags' },
    {
      key: 'freeResources', label: 'Free resources', kind: 'list', maxItems: 5,
      of: [
        { key: 'label', label: 'Label', kind: 'text', required: true, max: 80 },
        { key: 'url', label: 'URL', kind: 'url', required: true },
        { key: 'kind', label: 'Kind', kind: 'select', options: ['article', 'video', 'docs', 'course'] }
      ]
    }
  ]
};
