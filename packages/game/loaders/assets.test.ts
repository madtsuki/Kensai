import { existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ASSET_BUDGET_BYTES, collectRuntimeAssets } from "./assetManifest";

/** Every runtime asset the game references must exist under apps/website/public/assets (case-sensitive on Linux). */
const PUBLIC_ASSETS = join(import.meta.dirname, "..", "..", "..", "apps", "website", "public", "assets");

describe("runtime asset manifest", () => {
  const assets = collectRuntimeAssets();

  it("lists files that exist", () => {
    const missing = assets.filter((relativePath) => !existsSync(join(PUBLIC_ASSETS, relativePath)));
    expect(missing).toEqual([]);
  });

  it("covers heroes, enemies, bosses, tiles, FX and audio", () => {
    for (const fragment of ["Actor/Characters/NinjaDark", "Actor/Monsters/", "Actor/Boss/", "Tilesets", "FX/SlashFx", "Audio/"]) {
      expect(assets.some((path) => path.includes(fragment))).toBe(true);
    }
  });

  it("stays within the download budget", () => {
    const totalBytes = assets.reduce((sum, relativePath) => {
      const fullPath = join(PUBLIC_ASSETS, relativePath);
      return sum + (existsSync(fullPath) ? statSync(fullPath).size : 0);
    }, 0);
    expect(totalBytes).toBeLessThan(ASSET_BUDGET_BYTES);
  });
});
