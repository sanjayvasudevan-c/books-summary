import fixture from '../../../../../seed/fixtures/callno-parity.json';
import { callKey, callNumber, compareCall, normalizeCallNo } from '../callNo';

describe('callNo parity fixture', () => {
  it('normalizes like python', () => {
    for (const [raw, clean, valid] of fixture.normalize as [unknown, string | null, boolean][]) {
      expect(normalizeCallNo(raw)).toEqual({ clean, valid });
    }
  });
  it('keys like python', () => {
    for (const [clean, key] of fixture.keys as [string | null, unknown][]) {
      expect(callKey(clean)).toEqual(key);
    }
  });
  it('numbers like python', () => {
    for (const [clean, n] of fixture.numbers as [string, number | null][]) expect(callNumber(clean)).toBe(n);
  });
  it('sorts the shuffled fixture list into fixture order', () => {
    const items = [...(fixture.sorted as string[])];
    let seed = 7;
    for (let i = items.length - 1; i > 0; i--) {
      seed = (seed * 9301 + 49297) % 233280;
      const j = seed % (i + 1);
      [items[i], items[j]] = [items[j], items[i]];
    }
    expect(items.sort(compareCall)).toEqual(fixture.sorted);
  });
});
