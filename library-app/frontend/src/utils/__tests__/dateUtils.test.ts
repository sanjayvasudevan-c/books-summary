import { parseLibraryDate, getLoanTimingInfo } from '../dateUtils';

describe('parseLibraryDate', () => {
  const expected = new Date(2026, 11, 10);
  it('parses ISO', () => expect(parseLibraryDate('2026-12-10')).toEqual(expected));
  it('parses "Mon D, YYYY"', () => expect(parseLibraryDate('Dec 10, 2026')).toEqual(expected));
  it('parses without comma', () => expect(parseLibraryDate('Dec 10 2026')).toEqual(expected));
  it('returns a Date for undefined', () => expect(parseLibraryDate(undefined)).toBeInstanceOf(Date));
  it('handles month boundary', () => expect(parseLibraryDate('Jan 31, 2027')).toEqual(new Date(2027, 0, 31)));
  // TODO P2: IST day bounds (current code uses device-local time; not asserted here)
});

describe('getLoanTimingInfo', () => {
  afterEach(() => jest.useRealTimers());
  const at = (y: number, m: number, d: number) => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(y, m, d, 15, 30));
  };
  it('green with days remaining', () => {
    at(2026, 11, 5);
    const i = getLoanTimingInfo('2026-12-01', 'Dec 15, 2026');
    expect(i.daysRemaining).toBe(10);
    expect(i.daysLate).toBe(0);
    expect(i.fineRupees).toBe(0);
    expect(i.statusColor).toBe('green');
    expect(i.progressRatio).toBeCloseTo(4 / 14);
  });
  it('yellow when due tomorrow', () => {
    at(2026, 11, 14);
    expect(getLoanTimingInfo('2026-12-01', 'Dec 15, 2026').statusColor).toBe('yellow');
  });
  it('red on due day', () => {
    at(2026, 11, 15);
    const i = getLoanTimingInfo('2026-12-01', 'Dec 15, 2026');
    expect(i.daysRemaining).toBe(0);
    expect(i.statusColor).toBe('red');
  });
  it('charges Rs 2 per late day and caps progress at 1', () => {
    at(2026, 11, 18);
    const i = getLoanTimingInfo('2026-12-01', 'Dec 15, 2026');
    expect(i.daysLate).toBe(3);
    expect(i.fineRupees).toBe(6);
    expect(i.progressRatio).toBe(1);
  });
});
