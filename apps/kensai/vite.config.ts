import { copyFileSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import { ASSET_BUDGET_BYTES, collectRuntimeAssets } from "@kensai/game/loaders/assetManifest";

const root = fileURLToPath(new URL(".", import.meta.url));
const outDir = join(root, "dist");
/** Runtime assets live in the web app; the standalone build copies only the ones it needs. */
const publicAssets = join(root, "..", "website", "public", "assets");
const platform = process.env.KENSAI_PLATFORM ?? "itch";
/** Our site's origin for API calls from a portal-hosted build (itch.io, CrazyGames), e.g. https://kensai.example. Empty: the game plays offline. */
const apiBaseUrl = process.env.KENSAI_API_BASE_URL ?? "";
/** The game's version (this app's package.json), shown on the main menu. */
const gameManifest: unknown = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const gameVersion =
  typeof gameManifest === "object" && gameManifest !== null && "version" in gameManifest && typeof gameManifest.version === "string"
    ? gameManifest.version
    : "";

/** Copy only the assets the game references (see assetManifest.ts) and enforce the size budget. */
function copyRuntimeAssets(): Plugin {
  return {
    name: "kensai-runtime-assets",
    apply: "build",
    closeBundle() {
      let totalBytes = 0;
      for (const relativePath of collectRuntimeAssets()) {
        const source = join(publicAssets, relativePath);
        const target = join(outDir, "assets", relativePath);
        mkdirSync(dirname(target), { recursive: true });
        copyFileSync(source, target);
        totalBytes += statSync(source).size;
      }
      const megabytes = (totalBytes / 1024 / 1024).toFixed(1);
      if (totalBytes > ASSET_BUDGET_BYTES) {
        throw new Error(`Runtime assets are ${megabytes} MB, over the ${ASSET_BUDGET_BYTES / 1024 / 1024} MB budget`);
      }
      console.log(`kensai: copied runtime assets (${megabytes} MB) for platform "${platform}"`);
    },
  };
}

/**
 * Standalone build of the game (no Next.js): `pnpm build:game` writes a static
 * site to apps/kensai/dist/ for itch.io or portals. Choose the platform with
 * KENSAI_PLATFORM=itch|crazygames|web.
 */
export default defineConfig({
  root,
  base: "./",
  publicDir: false,
  define: {
    "process.env.NEXT_PUBLIC_PLATFORM": JSON.stringify(platform),
    "process.env.NEXT_PUBLIC_API_BASE_URL": JSON.stringify(apiBaseUrl),
    "process.env.NEXT_PUBLIC_DEMO_ADS": JSON.stringify(""),
    "process.env.NEXT_PUBLIC_E2E": JSON.stringify(""),
    "process.env.NEXT_PUBLIC_GAME_VERSION": JSON.stringify(gameVersion),
    "process.env.NODE_ENV": JSON.stringify("production"),
  },
  build: {
    outDir,
    emptyOutDir: true,
    chunkSizeWarningLimit: 2000,
  },
  plugins: [copyRuntimeAssets()],
});
