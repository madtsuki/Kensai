import type * as Phaser from "phaser";
import { getSettings } from "@kensai/settings/settings";
import {
  AUDIO_ASSETS,
  AUDIO_MIX,
  getAudioPath,
  musicVolume,
  sfxVolume,
  type MusicKey,
  type SfxKey,
} from "../config/audio";

/**
 * Decides whether an effect may play now: one per key per interval, and a cap
 * on how many play at once, so a crowd of hits doesn't stack into a wall of noise.
 */
export class SfxLimiter {
  private readonly lastPlayedAt = new Map<SfxKey, number>();
  private playing: number[] = [];

  constructor(
    private readonly minIntervalMs: number = AUDIO_MIX.sfxMinIntervalMs,
    private readonly maxConcurrent: number = AUDIO_MIX.maxConcurrentSfx,
    /** Assumed length of an effect when counting concurrent ones. */
    private readonly assumedDurationMs = 400
  ) {}

  tryPlay(key: SfxKey, now: number): boolean {
    const last = this.lastPlayedAt.get(key);
    if (last !== undefined && now - last < this.minIntervalMs) return false;
    this.playing = this.playing.filter((endsAt) => endsAt > now);
    if (this.playing.length >= this.maxConcurrent) return false;
    this.lastPlayedAt.set(key, now);
    this.playing.push(now + this.assumedDurationMs);
    return true;
  }
}

/** Manages music and SFX playback. Use via scene.sound or scene that has access to the game. */
export class AudioManager {
  private scene: Phaser.Scene;
  private currentMusicKey: string | null = null;
  /** The playing track, so volume changes reach it (several sounds can share a key). */
  private music: ReturnType<Phaser.Scene["sound"]["add"]> | null = null;
  private musicSlider = 0.7;
  private sfxSlider = 0.7;
  private readonly limiter = new SfxLimiter();
  /** Tracks being downloaded, by the loader fetching them. */
  private readonly loading = new Map<string, Phaser.Loader.LoaderPlugin>();

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.applySettings();
  }

  private applySettings(): void {
    const settings = getSettings();
    this.musicSlider = settings.musicVolume;
    this.sfxSlider = settings.sfxVolume;
  }

  /** Call when settings may have changed (e.g. from pause overlay). */
  refreshVolumes(): void {
    this.applySettings();
    const music = this.music;
    if (music !== null) this.safely(() => music.setVolume(musicVolume(this.musicSlider)));
  }

  /**
   * Plays a track. Only the menu track is in the boot download; any other is
   * loaded first through `loaderScene` (a loader only runs while its scene does).
   * A load cut short by a scene change starts again on the next call.
   */
  playMusic(key: MusicKey, loaderScene: Phaser.Scene): void {
    this.applySettings();
    const fullKey = musicKey(key);
    if (this.currentMusicKey === fullKey && (this.scene.sound.get(fullKey)?.isPlaying === true || this.loading.has(fullKey))) return;
    this.stopMusic();
    this.currentMusicKey = fullKey;
    this.whenLoaded(loaderScene, key, () => {
      if (this.currentMusicKey === fullKey) this.startWhenUnlocked(fullKey);
    });
  }

  /** Downloads tracks in the background, so later playMusic calls start at once. */
  prefetchMusic(loaderScene: Phaser.Scene, keys: readonly MusicKey[]): void {
    for (const key of keys) this.whenLoaded(loaderScene, key, () => undefined);
  }

  /** Runs `onLoaded` once the track is in the audio cache, loading it if needed. */
  private whenLoaded(loaderScene: Phaser.Scene, key: MusicKey, onLoaded: () => void): void {
    const fullKey = musicKey(key);
    if (this.scene.cache.audio.exists(fullKey)) {
      onLoaded();
      return;
    }
    const loader = this.loading.get(fullKey) ?? loaderScene.load;
    loader.once(`filecomplete-audio-${fullKey}`, onLoaded);
    if (this.loading.has(fullKey)) return;
    this.loading.set(fullKey, loader);
    loader.once(`filecomplete-audio-${fullKey}`, () => this.loading.delete(fullKey));
    // The scene's shutdown cancels its loader's files: forget them so they load again.
    loaderScene.events.once("shutdown", () => {
      if (this.loading.get(fullKey) === loader) this.loading.delete(fullKey);
    });
    loader.audio(fullKey, getAudioPath(AUDIO_ASSETS.music[key]));
    loader.start();
  }

  private startWhenUnlocked(fullKey: string): void {
    // Mobile browsers keep audio locked until the first touch; start the music then.
    if (this.scene.sound.locked) {
      this.scene.sound.once("unlocked", () => {
        if (this.currentMusicKey === fullKey) this.startMusic(fullKey);
      });
      return;
    }
    this.startMusic(fullKey);
  }

  private startMusic(fullKey: string): void {
    this.safely(() => {
      const music = this.scene.sound.add(fullKey, {
        volume: musicVolume(this.musicSlider),
        loop: true,
      });
      this.music = music;
      music.play();
    });
  }

  /** Audio must never break gameplay (e.g. a closed AudioContext after a hot reload). */
  private safely(play: () => void): void {
    try {
      play();
    } catch (error) {
      console.warn("Audio playback failed", error);
    }
  }

  stopMusic(): void {
    const key = this.currentMusicKey;
    if (key) {
      this.safely(() => this.scene.sound.stopByKey(key));
      this.currentMusicKey = null;
    }
    const music = this.music;
    if (music !== null) {
      this.music = null;
      this.safely(() => music.destroy());
    }
  }

  playSfx(key: SfxKey): void {
    this.applySettings();
    const volume = sfxVolume(this.sfxSlider, key);
    if (volume <= 0) return;
    if (!this.limiter.tryPlay(key, performance.now())) return;
    const fullKey = `sfx-${key}`;
    this.safely(() => {
      this.scene.sound.get(fullKey)?.stop();
      const sfx = this.scene.sound.add(fullKey, { volume });
      sfx.once("complete", () => sfx.destroy());
      sfx.play();
    });
  }

  stopAll(): void {
    this.stopMusic();
  }
}

export function getAudioManager(scene: Phaser.Scene): AudioManager | undefined {
  const value = scene.registry.get("audioManager");
  return value instanceof AudioManager ? value : undefined;
}

function musicKey(key: MusicKey): string {
  return `music-${key}`;
}

/**
 * Boot download: every sound effect and the menu track. The other tracks (most
 * of the audio's size) load when a scene first plays them (AudioManager.playMusic)
 * or prefetches them, so phones on mobile data reach the menu sooner.
 */
export function preloadAudio(scene: Phaser.Scene): void {
  scene.load.audio(musicKey("menu"), getAudioPath(AUDIO_ASSETS.music.menu));
  for (const [key, path] of Object.entries(AUDIO_ASSETS.sfx)) {
    scene.load.audio(`sfx-${key}`, getAudioPath(path));
  }
}
