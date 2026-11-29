import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ASSET_BUDGET_BYTES, collectRuntimeAssets } from "./assetManifest";
import { BOSSES } from "../content/bosses";

/** Width and height from a PNG's IHDR chunk. */
function pngSize(path: string): { readonly width: number; readonly height: number } {
  const header = readFileSync(path).subarray(16, 24);
  return { width: header.readUInt32BE(0), height: header.readUInt32BE(4) };
}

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

  it("slices every boss sheet into whole frames", () => {
    for (const boss of BOSSES) {
      for (const sheet of [boss.idle, boss.walk]) {
        if (sheet === undefined) continue;
        const size = pngSize(join(PUBLIC_ASSETS, boss.assetPath, sheet.file));
        expect({ boss: boss.id, file: sheet.file, width: size.width, height: size.height }).toEqual({
          boss: boss.id,
          file: sheet.file,
          width: sheet.frameWidth * sheet.frames,
          height: sheet.frameHeight,
        });
      }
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
