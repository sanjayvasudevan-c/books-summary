import { AmbientPlayer, createAmbient } from '../ambient';

const Q = { start: '22:00', end: '07:00' };
const noon = new Date(2026, 11, 12, 12);
const night = new Date(2026, 11, 12, 23);

function fake() {
  const log: string[] = [];
  const vols: number[] = [];
  const player: AmbientPlayer = {
    load: async (s) => void log.push(`load:${s}`),
    setVolume: (v) => void vols.push(v),
    play: () => void log.push('play'),
    pause: () => void log.push('pause'),
    release: () => void log.push('release')
  };
  return { player, log, vols };
}
const mk = (over: Partial<Parameters<typeof createAmbient>[0]> = {}) => {
  const f = fake();
  let clock = noon;
  const a = createAmbient({
    player: f.player,
    resolveSource: async (id) => (id === 'missing' ? null : `https://x/${id}.m4a`),
    quiet: () => Q,
    now: () => clock,
    ...over
  });
  return { ...f, a, setClock: (d: Date) => (clock = d) };
};

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it('is muted by default: nothing loads or plays until the student turns it on', () => {
  const { a, log } = mk();
  expect(a.status()).toBe('off');
  expect(log).toEqual([]);
});

it('fades in over 1.5 s up to gain 0.25 and never above', async () => {
  const { a, vols, log } = mk();
  expect(await a.setOn(true)).toBe('playing');
  expect(log).toEqual(['load:https://x/soft-pad.m4a', 'play']);
  expect(vols[0]).toBe(0);
  jest.advanceTimersByTime(1500);
  const max = Math.max(...vols);
  expect(max).toBeCloseTo(0.25, 5);
  expect(vols.every((v) => v <= 0.25 + 1e-9)).toBe(true);
  expect(vols.length).toBe(16); // initial 0 plus 15 steps of 100 ms
  jest.advanceTimersByTime(5000);
  expect(vols.length).toBe(16); // the fade stops by itself
});

it('pause (blur or background) stops at once and resume fades in again', async () => {
  const { a, log, vols } = mk();
  await a.setOn(true);
  jest.advanceTimersByTime(300);
  a.pause();
  expect(log[log.length - 1]).toBe('pause');
  expect(a.status()).toBe('paused');
  const n = vols.length;
  jest.advanceTimersByTime(3000);
  expect(vols.length).toBe(n); // the old fade does not keep running
  expect(await a.resume()).toBe('playing');
  expect(log.filter((l) => l === 'play')).toHaveLength(2);
  expect(log.filter((l) => l.startsWith('load'))).toHaveLength(1); // loaded once
});

it('is silent in quiet hours: setOn is refused, and a running loop stops on tick', async () => {
  const q = mk();
  q.setClock(night);
  expect(await q.a.setOn(true)).toBe('quiet');
  expect(q.log).toEqual([]);
  const r = mk();
  await r.a.setOn(true);
  r.setClock(night);
  r.a.tick();
  expect(r.log[r.log.length - 1]).toBe('pause');
  expect(r.a.status()).toBe('quiet');
});

it('turning off stops playback and resume stays off', async () => {
  const { a, log } = mk();
  await a.setOn(true);
  expect(await a.setOn(false)).toBe('off');
  expect(log[log.length - 1]).toBe('pause');
  expect(await a.resume()).toBe('off');
});

it('an unregistered track reports unavailable and plays nothing', async () => {
  const { a, log } = mk();
  expect(await a.setOn(true, 'missing')).toBe('unavailable');
  expect(log).toEqual([]);
});

it('switching track reloads; dispose releases the player', async () => {
  const { a, log } = mk();
  await a.setOn(true, 'soft-pad');
  await a.setOn(true, 'rain-hush');
  expect(log.filter((l) => l.startsWith('load'))).toEqual(['load:https://x/soft-pad.m4a', 'load:https://x/rain-hush.m4a']);
  a.dispose();
  expect(log[log.length - 1]).toBe('release');
});

it('switching off while the file is still loading ends muted', async () => {
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  const f = fake();
  const slow: AmbientPlayer = { ...f.player, load: async () => gate };
  const a = createAmbient({ player: slow, resolveSource: async () => 'u', quiet: () => Q, now: () => noon });
  const p = a.setOn(true);
  await a.setOn(false);
  release();
  expect(await p).toBe('off');
  expect(f.log).not.toContain('play');
});
