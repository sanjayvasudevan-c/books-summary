import type { AmbientPlayer } from './ambient';

/**
 * expo-audio adapter. The module is required lazily so tests, the web build of other screens and students who never
 * unmute never load it. Respects the device silent switch (playsInSilentMode false) and never plays in the background.
 */
export function createExpoAmbientPlayer(): AmbientPlayer {
  let player: { loop: boolean; volume: number; play(): void; pause(): void; remove(): void; replace(s: unknown): void } | null = null;
  // Local shape of the two expo-audio calls used, so type-checking does not depend on the package being installed.
  type AudioModule = {
    setAudioModeAsync(m: { playsInSilentMode: boolean; shouldPlayInBackground: boolean }): Promise<void>;
    createAudioPlayer(src: { uri: string }): unknown;
  };
  const audio = () => require('expo-audio') as AudioModule;
  return {
    async load(src) {
      const mod = audio();
      await mod.setAudioModeAsync({ playsInSilentMode: false, shouldPlayInBackground: false });
      if (player) player.replace({ uri: src });
      else player = mod.createAudioPlayer({ uri: src }) as unknown as NonNullable<typeof player>;
      player.loop = true;
      player.volume = 0;
    },
    setVolume(v) {
      if (player) player.volume = v;
    },
    play() {
      player?.play();
    },
    pause() {
      player?.pause();
    },
    release() {
      player?.remove();
      player = null;
    }
  };
}
