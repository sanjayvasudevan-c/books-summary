import { ContentSpec, Issue } from '../types';

export const roadmapSpec: ContentSpec = {
  type: 'roadmap', label: 'Roadmap', collection: 'roadmaps', titleKey: 'title', naturalKey: 'slug',
  fields: [
    { key: 'slug', label: 'Slug', kind: 'text', required: true, pattern: 'slug', max: 60 },
    { key: 'title', label: 'Title', kind: 'text', required: true, max: 100 },
    { key: 'domain', label: 'Domain', kind: 'text', required: true, max: 60 },
    { key: 'summary', label: 'Summary', kind: 'longtext', required: true, max: 600 },
    { key: 'level', label: 'Level', kind: 'select', options: ['Beginner', 'Intermediate', 'Advanced'] },
    { key: 'estWeeks', label: 'Estimated weeks', kind: 'number', min: 1, max: 104 },
    { key: 'order', label: 'Order', kind: 'number', min: 0, max: 999 },
    {
      key: 'stages', label: 'Stages', kind: 'list', minItems: 3, maxItems: 15,
      of: [
        { key: 'id', label: 'Stage id', kind: 'text', required: true, pattern: 'slug', max: 60 },
        { key: 'title', label: 'Title', kind: 'text', required: true, max: 80 },
        { key: 'description', label: 'Description', kind: 'longtext', required: true, max: 500 },
        { key: 'topics', label: 'Topics', kind: 'topicRefs', minItems: 1 },
        { key: 'outcomes', label: 'Outcomes', kind: 'list', maxItems: 5, of: [{ key: '', label: 'Outcome', kind: 'text', max: 120 }] },
        { key: 'pinnedTitleIds', label: 'Pinned books', kind: 'titleRefs' },
        {
          key: 'freeResources', label: 'Free resources', kind: 'list', maxItems: 5,
          of: [
            { key: 'label', label: 'Label', kind: 'text', required: true, max: 80 },
            { key: 'url', label: 'URL', kind: 'url', required: true }
          ]
        },
        { key: 'optional', label: 'Optional stage', kind: 'bool' },
        { key: 'estHours', label: 'Estimated hours', kind: 'number', min: 0, max: 500 }
      ]
    }
  ],
  extra(value): Issue[] {
    if (!Array.isArray(value.stages)) return [];
    const seen = new Set<string>();
    const out: Issue[] = [];
    value.stages.forEach((st: any, i: number) => {
      const id = st && typeof st.id === 'string' ? st.id : '';
      if (id && seen.has(id)) out.push({ field: `stages.${i}.id`, code: 'duplicate' });
      seen.add(id);
    });
    return out;
  }
};
