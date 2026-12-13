import { isQuietHour, sessionGate, weekKey, dateKey } from '../quiet';

const Q = { start: '22:00', end: '07:00' };
const at = (h: number, m = 0) => new Date(2026, 11, 12, h, m, 0); // local time

describe('isQuietHour', () => {
  it('wraps midnight', () => {
    expect(isQuietHour(at(23), Q)).toBe(true);
    expect(isQuietHour(at(2), Q)).toBe(true);
    expect(isQuietHour(at(12), Q)).toBe(false);
  });
  it('start is inclusive and end is exclusive', () => {
    expect(isQuietHour(at(22, 0), Q)).toBe(true);
    expect(isQuietHour(at(21, 59), Q)).toBe(false);
    expect(isQuietHour(at(6, 59), Q)).toBe(true);
    expect(isQuietHour(at(7, 0), Q)).toBe(false);
  });
  it('handles a same-day window and an empty one', () => {
    expect(isQuietHour(at(13), { start: '12:00', end: '14:00' })).toBe(true);
    expect(isQuietHour(at(15), { start: '12:00', end: '14:00' })).toBe(false);
    expect(isQuietHour(at(3), { start: '05:00', end: '05:00' })).toBe(false);
  });
  it('bad config means never quiet', () => {
    expect(isQuietHour(at(3), { start: 'x', end: '07:00' })).toBe(false);
  });
});

describe('sessionGate', () => {
  const cfg = { sessionsPerDay: 3, quiet: Q };
  const today = dateKey(at(12));
  it('allows when nothing was started today', () => {
    expect(sessionGate(undefined, at(12), cfg)).toEqual({ allowed: true, left: 3 });
  });
  it('a counter of another day resets', () => {
    expect(sessionGate({ date: '2020-01-01', n: 3 }, at(12), cfg)).toEqual({ allowed: true, left: 3 });
  });
  it('blocks the fourth session', () => {
    expect(sessionGate({ date: today, n: 2 }, at(12), cfg)).toEqual({ allowed: true, left: 1 });
    expect(sessionGate({ date: today, n: 3 }, at(12), cfg)).toEqual({ allowed: false, reason: 'limit', left: 0 });
  });
  it('quiet hours win over everything', () => {
    expect(sessionGate(undefined, at(23), cfg)).toEqual({ allowed: false, reason: 'quiet', left: 3 });
  });
});

describe('keys', () => {
  it('weekKey is ISO like 2026-W50', () => {
    expect(weekKey(new Date(2026, 11, 12))).toBe('2026-W50');
    expect(weekKey(new Date(2027, 0, 1))).toBe('2026-W53');
  });
});
