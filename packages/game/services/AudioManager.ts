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
  private musicSlider = 0.7;
  private sfxSlider = 0.7;
  private readonly limiter = new SfxLimiter();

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
    const music = this.scene.sound.get(this.currentMusicKey ?? "");
    const setVolume = music && typeof music === "object" && "setVolume" in music
      ? Object.getOwnPropertyDescriptor(music, "setVolume")?.value
      : undefined;
    if (typeof setVolume === "function") {
      Reflect.apply(setVolume, music, [musicVolume(this.musicSlider)]);
    }
  }

  playMusic(key: MusicKey): void {
    this.applySettings();
    const fullKey = `music-${key}`;
    if (this.currentMusicKey === fullKey) return;
    this.stopMusic();
    this.currentMusicKey = fullKey;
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

/** Load all audio assets into the given scene's loader. */
export function preloadAudio(scene: Phaser.Scene): void {
  for (const [key, path] of Object.entries(AUDIO_ASSETS.music)) {
    scene.load.audio(`music-${key}`, getAudioPath(path));
  }
  for (const [key, path] of Object.entries(AUDIO_ASSETS.sfx)) {
    scene.load.audio(`sfx-${key}`, getAudioPath(path));
  }
}
