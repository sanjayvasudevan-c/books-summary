import { learned, markSeen, openedBook, rollWeek, startSession, toggleSaved, emptyActivity, SAVED_CAP } from '../activity';

const D = new Date(2026, 11, 12, 10);
const NEXT_WEEK = new Date(2026, 11, 20, 10);

describe('activity reducers', () => {
  it('learned counts once per card and week (cannot be farmed)', () => {
    let a = emptyActivity(D);
    const r1 = learned(a, 'r1', D);
    expect(r1.counted).toBe(true);
    const r2 = learned(r1.next, 'r1', D);
    expect(r2.counted).toBe(false);
    expect(r2.next.reelsLearned).toBe(1);
    expect(learned(r2.next, 'r2', D).next.reelsLearned).toBe(2);
  });
  it('a new week resets counters but keeps saved cards', () => {
    const a = toggleSaved(learned(emptyActivity(D), 'r1', D).next, 'r9', D);
    const b = rollWeek(a, NEXT_WEEK);
    expect(b.reelsLearned).toBe(0);
    expect(b.learnedIds).toEqual([]);
    expect(b.reelsSaved).toEqual(['r9']);
    expect(learned(a, 'r1', NEXT_WEEK).counted).toBe(true);
  });
  it('startSession counts per day and restarts on a new day', () => {
    let a = startSession(undefined, D);
    a = startSession(a, D);
    expect(a.sessionsToday).toEqual({ date: '2026-12-12', n: 2 });
    expect(startSession(a, NEXT_WEEK).sessionsToday).toEqual({ date: '2026-12-20', n: 1 });
  });
  it('save toggles and is capped', () => {
    let a = toggleSaved(undefined, 'a', D);
    expect(a.reelsSaved).toEqual(['a']);
    expect(toggleSaved(a, 'a', D).reelsSaved).toEqual([]);
    for (let i = 0; i < SAVED_CAP + 20; i++) a = toggleSaved(a, `x${i}`, D);
    expect(a.reelsSaved).toHaveLength(SAVED_CAP);
    expect(a.reelsSaved[SAVED_CAP - 1]).toBe(`x${SAVED_CAP + 19}`);
  });
  it('seen list is capped and de-duplicated; opening a book counts', () => {
    const a = markSeen(markSeen(undefined, ['a', 'b'], D), ['b', 'c'], D);
    expect(a.seenIds).toEqual(['a', 'b', 'c']);
    expect(openedBook(a, D).booksOpened).toBe(1);
  });
});
