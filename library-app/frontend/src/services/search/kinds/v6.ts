import type { SearchKind } from '../kinds';

/** Post doc ids are `<kind>:<postId>[#n]` (see backend app/packs/kinds/v6.py); weekly ids are `<week>#<n>`. */
const parsePost = (id: string): { kind: string; id: string } => {
  const m = /^(article|podcast|event):([^#]+)/.exec(id);
  return m ? { kind: m[1], id: m[2] } : { kind: 'article', id };
};

/** Search kinds of lane V6. The lane owns this file. */
export const KINDS_V6: SearchKind[] = [
  {
    kind: 'post',
    label: 'Articles and podcasts',
    order: 40,
    open: (d) => {
      const p = parsePost(d.id);
      return p.kind === 'podcast'
        ? { route: 'episode', params: { id: p.id } }
        : p.kind === 'event'
          ? { route: 'events', params: { id: p.id } }
          : { route: 'article', params: { id: p.id } };
    }
  },
  {
    kind: 'weekly',
    label: 'Tech Weekly',
    order: 60,
    open: (d) => ({ route: 'techweekly', params: { week: d.parent ?? d.id.split('#')[0] } })
  }
];
