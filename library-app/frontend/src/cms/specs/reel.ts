import { ContentSpec, FieldSpec, Issue } from '../types';
import { isHttps } from '../validate';

export const REEL_TYPES = ['hook', 'fact', 'concept', 'quiz', 'stat', 'analogy', 'myth', 'where', 'roadmap', 'club'];
const CTA_KINDS = ['title', 'stage', 'post', 'issue', 'url'];
const bullets = (o: Partial<FieldSpec> = {}): FieldSpec => ({
  key: 'bullets', label: 'Bullets', kind: 'list', of: [{ key: '', label: 'Bullet', kind: 'text', max: 90 }], ...o
});
const txt = (key: string, label: string, max: number, required = false): FieldSpec => ({ key, label, kind: 'text', max, required });

export const reelSpec: ContentSpec = {
  type: 'reel', label: 'Reel card', collection: 'reels', titleKey: 'headline', naturalKey: 'id',
  variantKey: 'type',
  fields: [
    { key: 'type', label: 'Card type', kind: 'select', required: true, options: REEL_TYPES },
    { key: 'layout', label: 'Layout', kind: 'select', options: ['gradient', 'cover', 'split', 'stat'] },
    txt('palette', 'Palette', 20),
    txt('headline', 'Headline', 90, true),
    { key: 'body', label: 'Body', kind: 'longtext', max: 220 },
    bullets({ maxItems: 6 }),
    { key: 'titleId', label: 'Book (Title ID)', kind: 'text', refKind: 'title', max: 20 },
    { key: 'ctaKind', label: 'Button opens', kind: 'select', options: CTA_KINDS },
    txt('ctaId', 'Button target', 200),
    txt('sourceNote', 'Source note', 200),
    { key: 'sourceUrl', label: 'Source link', kind: 'url' },
    { key: 'topics', label: 'Topics', kind: 'topicRefs', minItems: 1 },
    { key: 'ambient', label: 'Ambient sound', kind: 'select', options: ['soft-pad', 'rain-hush', 'warm-drone', 'night-bells'] },
    { key: 'durationHintSec', label: 'Duration hint (s)', kind: 'number', min: 3, max: 60 }
  ],
  variants: {
    hook: [{ key: 'titleId', label: 'Book (Title ID)', kind: 'text', required: true, refKind: 'title', max: 20 }],
    fact: [],
    concept: [bullets({ minItems: 2, maxItems: 4 })],
    quiz: [txt('front', 'Question', 140, true), txt('back', 'Answer', 140, true)],
    stat: [txt('statValue', 'Big number', 20, true), txt('statUnit', 'Unit', 20), txt('statCaption', 'Caption', 80, true)],
    analogy: [],
    myth: [txt('myth', 'Myth', 140, true), txt('fact', 'Fact', 140, true)],
    where: [{ key: 'titleId', label: 'Book (Title ID)', kind: 'text', required: true, refKind: 'title', max: 20 }],
    roadmap: [{ key: 'ctaKind', label: 'Button opens', kind: 'select', required: true, options: ['stage'] }],
    club: [{ key: 'ctaKind', label: 'Button opens', kind: 'select', required: true, options: ['post'] }]
  },
  extra(value, ctx): Issue[] {
    const out: Issue[] = [];
    const s = (k: string) => (typeof value[k] === 'string' ? (value[k] as string) : '');
    if (value.type === 'fact') {
      const byTitle = s('titleId') !== '' && (!ctx.titleIds || ctx.titleIds.has(s('titleId')));
      if (s('sourceUrl') === '' && !byTitle) out.push({ field: 'sourceUrl', code: 'source_required' });
    }
    const kind = s('ctaKind');
    if (kind !== '' && CTA_KINDS.includes(kind)) {
      const id = s('ctaId');
      if (id === '') out.push({ field: 'ctaId', code: 'required' });
      else if (kind === 'url') {
        if (!isHttps(id)) out.push({ field: 'ctaId', code: 'bad_url' });
      } else {
        const set = kind === 'title' ? ctx.titleIds : kind === 'stage' ? ctx.stageIds : kind === 'post' ? ctx.postIds : ctx.issueIds;
        if (set && !set.has(id)) out.push({ field: 'ctaId', code: 'bad_ref' });
      }
    }
    return out;
  }
};
