import type Phaser from "phaser";
import { getSettings } from "@/lib/settings";
import {
  AUDIO_ASSETS,
  getAudioPath,
  type MusicKey,
  type SfxKey,
} from "../config/audio";

/** Manages music and SFX playback. Use via scene.sound or scene that has access to the game. */
export class AudioManager {
  private scene: Phaser.Scene;
  private currentMusicKey: string | null = null;
  private musicVolume = 0.7;
  private sfxVolume = 0.7;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.applySettings();
  }

  private applySettings(): void {
    const settings = getSettings();
    this.musicVolume = settings.musicVolume;
    this.sfxVolume = settings.sfxVolume;
  }

  /** Call when settings may have changed (e.g. from pause overlay). */
  refreshVolumes(): void {
    this.applySettings();
    const music = this.scene.sound.get(this.currentMusicKey ?? "");
    const setVolume = music && typeof music === "object" && "setVolume" in music
      ? Object.getOwnPropertyDescriptor(music, "setVolume")?.value
      : undefined;
    if (typeof setVolume === "function") {
      Reflect.apply(setVolume, music, [this.musicVolume]);
    }
  }

  playMusic(key: MusicKey): void {
    this.applySettings();
    const fullKey = `music-${key}`;
    if (this.currentMusicKey === fullKey) return;
    this.stopMusic();
    this.currentMusicKey = fullKey;
    this.safely(() => {
      const music = this.scene.sound.add(fullKey, {
        volume: this.musicVolume,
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
    if (this.sfxVolume <= 0) return;
    const fullKey = `sfx-${key}`;
    this.safely(() => {
      this.scene.sound.get(fullKey)?.stop();
      const sfx = this.scene.sound.add(fullKey, {
        volume: this.sfxVolume,
      });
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
