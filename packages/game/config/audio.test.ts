import { describe, expect, it } from "vitest";
import { AUDIO_MIX, musicVolume, sfxVolume } from "./audio";
import { SfxLimiter } from "../services/AudioManager";

describe("audio mix", () => {
  it("keeps music under effects and well below full scale", () => {
    expect(musicVolume(1)).toBeLessThanOrEqual(0.5);
    expect(musicVolume(1)).toBeLessThan(sfxVolume(1, "menuAccept"));
  });

  it("trims the harshest effects", () => {
    expect(sfxVolume(1, "enemyDeath")).toBeLessThan(sfxVolume(1, "menuAccept"));
  });

  it("is silent at 0 and clamps out-of-range sliders", () => {
    expect(musicVolume(0)).toBe(0);
    expect(sfxVolume(0, "hit")).toBe(0);
    expect(musicVolume(5)).toBe(AUDIO_MIX.musicGain);
  });
});

describe("SfxLimiter", () => {
  it("drops repeats of the same effect within the interval", () => {
    const limiter = new SfxLimiter(60, 8);
    expect(limiter.tryPlay("hit", 0)).toBe(true);
    expect(limiter.tryPlay("hit", 30)).toBe(false);
    expect(limiter.tryPlay("hit", 61)).toBe(true);
  });

  it("caps concurrent effects", () => {
    const limiter = new SfxLimiter(0, 2, 400);
    expect(limiter.tryPlay("hit", 0)).toBe(true);
    expect(limiter.tryPlay("coin", 0)).toBe(true);
    expect(limiter.tryPlay("slash", 0)).toBe(false);
    expect(limiter.tryPlay("slash", 401)).toBe(true);
  });
});
