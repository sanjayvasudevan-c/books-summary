import { ContentSpec, Issue } from '../types';

export const weeklyIssueSpec: ContentSpec = {
  type: 'weeklyIssue', label: 'Tech Weekly issue', collection: 'weeklyIssues', titleKey: 'title', naturalKey: 'week',
  fields: [
    { key: 'week', label: 'Week (YYYY-Www)', kind: 'text', required: true, pattern: 'isoweek' },
    { key: 'title', label: 'Title', kind: 'text', required: true, max: 100 },
    { key: 'intro', label: 'Intro', kind: 'longtext', max: 600 },
    {
      key: 'items', label: 'Items', kind: 'list', minItems: 5, maxItems: 12,
      of: [
        { key: 'kind', label: 'Kind', kind: 'select', required: true, options: ['news', 'repo'] },
        { key: 'title', label: 'Title', kind: 'text', required: true, max: 140 },
        { key: 'url', label: 'URL', kind: 'url', required: true },
        { key: 'source', label: 'Source', kind: 'text', required: true, max: 60 },
        { key: 'note', label: 'Why it matters (2 lines)', kind: 'longtext', required: true, max: 240 },
        { key: 'topics', label: 'Topics', kind: 'topicRefs' },
        { key: 'linkedTitleIds', label: 'Linked books', kind: 'titleRefs' },
        { key: 'repoStars', label: 'Stars', kind: 'number', min: 0, max: 10000000 },
        { key: 'repoLanguage', label: 'Language', kind: 'text', max: 40 },
        { key: 'repoLicense', label: 'License', kind: 'text', max: 40 }
      ]
    }
  ],
  extra(value): Issue[] {
    if (!Array.isArray(value.items)) return [];
    const out: Issue[] = [];
    const seen = new Set<string>();
    value.items.forEach((it: any, i: number) => {
      const url = it && typeof it.url === 'string' ? it.url : '';
      if (!url) return;
      if (/[?&](utm_[a-z]+|fbclid|gclid)=/i.test(url)) out.push({ field: `items.${i}.url`, code: 'bad_url' });
      const canon = url.replace(/#.*$/, '').replace(/\/+$/, '').toLowerCase();
      if (seen.has(canon)) out.push({ field: `items.${i}.url`, code: 'duplicate' });
      seen.add(canon);
    });
    return out;
  }
};
