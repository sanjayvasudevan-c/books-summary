import { isQuietHour } from './quiet';
import { QuietHours } from './types';

/** What the controller needs from an audio engine (expo-audio in the app, a fake in tests). */
export interface AmbientPlayer {
  load(src: string): Promise<void>;
  setVolume(v: number): void;
  play(): void;
  pause(): void;
  release(): void;
}

export interface AmbientDeps {
  player: AmbientPlayer;
  /** Track id (soft-pad, rain-hush, ...) to a playable URL, or null when it is not registered. */
  resolveSource: (trackId: string) => Promise<string | null>;
  quiet: () => QuietHours;
  now?: () => Date;
  /** Peak volume (the loops are already -20 dBFS; 0.25 keeps them under the content). */
  gain?: number;
  fadeMs?: number;
  stepMs?: number;
  schedule?: (fn: () => void, ms: number) => unknown;
  cancel?: (h: unknown) => void;
}

export type AmbientStatus = 'off' | 'playing' | 'paused' | 'quiet' | 'unavailable';

export interface Ambient {
  /** The student's choice (muted by default). Returns the effective status. */
  setOn(on: boolean, trackId?: string): Promise<AmbientStatus>;
  /** Leaving the screen or the app going to the background: stop at once, keep the choice. */
  pause(): void;
  /** Back on screen: fades in again when the choice is on and it is not quiet time. */
  resume(): Promise<AmbientStatus>;
  /** Quiet hours may start while the screen is open. */
  tick(): void;
  status(): AmbientStatus;
  dispose(): void;
}

export function createAmbient(deps: AmbientDeps): Ambient {
  const gain = deps.gain ?? 0.25;
  const fadeMs = deps.fadeMs ?? 1500;
  const stepMs = deps.stepMs ?? 100;
  const now = deps.now ?? (() => new Date());
  const schedule = deps.schedule ?? ((fn, ms) => setTimeout(fn, ms));
  const cancel = deps.cancel ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
  let wanted = false;
  let track = 'soft-pad';
  let loadedTrack: string | null = null;
  let playing = false;
  let unavailable = false;
  let timer: unknown = null;
  let epoch = 0;

  const quiet = () => isQuietHour(now(), deps.quiet());
  const stopTimer = () => {
    if (timer !== null) cancel(timer);
    timer = null;
  };

  const halt = () => {
    epoch++;
    stopTimer();
    if (playing) {
      deps.player.pause();
      deps.player.setVolume(0);
    }
    playing = false;
  };

  const fadeIn = () => {
    const my = ++epoch;
    stopTimer();
    const steps = Math.max(1, Math.round(fadeMs / stepMs));
    let i = 0;
    deps.player.setVolume(0);
    deps.player.play();
    playing = true;
    const next = () => {
      if (my !== epoch) return;
      i++;
      deps.player.setVolume(Math.min(gain, (gain * i) / steps));
      if (i < steps) timer = schedule(next, stepMs);
      else timer = null;
    };
    timer = schedule(next, stepMs);
  };

  const start = async (): Promise<AmbientStatus> => {
    if (quiet()) {
      halt();
      return 'quiet';
    }
    if (loadedTrack !== track) {
      const src = await deps.resolveSource(track);
      if (!src) {
        unavailable = true;
        return 'unavailable';
      }
      await deps.player.load(src);
      loadedTrack = track;
    }
    unavailable = false;
    if (!wanted) return 'off'; // switched off while loading
    fadeIn();
    return 'playing';
  };

  const status = (): AmbientStatus => {
    if (!wanted) return 'off';
    if (unavailable) return 'unavailable';
    if (quiet()) return 'quiet';
    return playing ? 'playing' : 'paused';
  };

  return {
    async setOn(on, trackId) {
      if (trackId && trackId !== track) {
        track = trackId;
        loadedTrack = null;
      }
      wanted = on;
      if (!on) {
        halt();
        return 'off';
      }
      return start();
    },
    pause() {
      halt();
    },
    async resume() {
      if (!wanted) return 'off';
      return start();
    },
    tick() {
      if (playing && quiet()) halt();
    },
    status,
    dispose() {
      halt();
      wanted = false;
      deps.player.release();
    }
  };
}
