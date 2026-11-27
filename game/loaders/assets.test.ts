import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ALL_ENEMY_PROFILES } from "../content/enemies";
import { HERO_PROFILES } from "../content/heroes";
import { DUNGEON_TILESETS } from "../dungeon/tiles";
import { SLASH_FX } from "./FxLoader";
import { AUDIO_ASSETS } from "../config/audio";
import { BOSSES } from "../content/bosses";
import { V1_HERO_IDS } from "../content/heroes";

/** Every runtime asset the game references must exist under public/assets (case-sensitive on Linux). */
const PUBLIC_ASSETS = join(process.cwd(), "public", "assets");

function assetExists(relativePath: string): boolean {
  return existsSync(join(PUBLIC_ASSETS, relativePath));
}

describe("runtime assets", () => {
  it("has every enemy sheet", () => {
    for (const profile of Object.values(ALL_ENEMY_PROFILES)) {
      const file = `${profile.assetPath}/${profile.assetFileName ?? "SpriteSheet.png"}`;
      expect(assetExists(file), file).toBe(true);
    }
  });

  it("has every hero animation and projectile", () => {
    for (const hero of Object.values(HERO_PROFILES)) {
      for (const sheet of ["Idle.png", "Walk.png", "Attack.png"]) {
        const file = `${hero.assetPath}/SeparateAnim/${sheet}`;
        expect(assetExists(file), file).toBe(true);
      }
      expect(assetExists(hero.projectileAssetPath), hero.projectileAssetPath).toBe(true);
    }
  });

  it("has dungeon tilesets and FX", () => {
    for (const tileset of Object.values(DUNGEON_TILESETS)) {
      expect(assetExists(tileset.path), tileset.path).toBe(true);
    }
    for (const path of Object.values(SLASH_FX)) {
      expect(assetExists(path), path).toBe(true);
    }
    for (const path of [
      "FX/Projectile/EnergyBall.png",
      "Items/Treasure/LittleTreasureChest.png",
      "FX/Magic/Circle/SpriteSheetWhite.png",
      "Items/Potion/Heart.png",
    ]) {
      expect(assetExists(path), path).toBe(true);
    }
  });

  it("has every boss sheet and hero faceset", () => {
    for (const boss of BOSSES) {
      for (const file of [boss.idle.file, boss.walk?.file, boss.faceset]) {
        if (file === undefined) continue;
        expect(assetExists(`${boss.assetPath}/${file}`), file).toBe(true);
      }
    }
    for (const heroId of V1_HERO_IDS) {
      const hero = HERO_PROFILES[heroId];
      expect(hero).toBeDefined();
      if (hero !== undefined) expect(assetExists(`${hero.assetPath}/Faceset.png`)).toBe(true);
    }
  });

  it("has every bound audio file", () => {
    for (const group of [AUDIO_ASSETS.music, AUDIO_ASSETS.sfx]) {
      for (const path of Object.values(group)) {
        expect(assetExists(join("Audio", path)), path).toBe(true);
      }
    }
  });
});
