import { newId } from '../ids';

describe('newId', () => {
  it('matches the prefix-and-10-chars shape', () => {
    expect(newId('REQ')).toMatch(/^REQ-[A-Z0-9]{10}$/);
    expect(newId('LOAN')).toMatch(/^LOAN-[A-Z0-9]{10}$/);
  });
  it('does not collide across 20,000 calls in the same millisecond', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 20000; i++) seen.add(newId('REQ'));
    expect(seen.size).toBe(20000);
  });
});
