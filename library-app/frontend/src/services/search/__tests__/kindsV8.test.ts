import { groupByKind, registerSearchKind, resetSearchKinds } from '../kinds';
import { KINDS_V8 } from '../kinds/v8';

beforeEach(() => { resetSearchKinds(); KINDS_V8.forEach(registerSearchKind); });

describe('V8 search kind', () => {
  it('groups stage docs under "Roadmap stages" and opens the roadmap route with the roadmap id', () => {
    const doc = { kind: 'stage', id: 'devops/git', title: 'Git (DevOps)', text: 't', topics: [], parent: 'devops' };
    const [g] = groupByKind([doc]);
    expect(g.kind.label).toBe('Roadmap stages');
    expect(g.kind.open(doc)).toEqual({ route: 'roadmaps', params: { id: 'devops' } });
  });
  it('falls back to the id prefix when parent is missing', () => {
    expect(KINDS_V8[0].open({ kind: 'stage', id: 'ai/ml', title: 't', text: 't', topics: [] })).toEqual({ route: 'roadmaps', params: { id: 'ai' } });
  });
});
