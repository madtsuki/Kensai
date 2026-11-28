#!/usr/bin/env node
/**
 * Copies a character's assets from assets/Actor/Characters/{name}/SeparateAnim/
 * to public/assets/game/{assetPrefix}-idle.png, etc.
 *
 * Usage: pnpm copy-character <characterId> [assetPrefix]
 * Example: pnpm copy-character NinjaRed ninja-red
 * Example: pnpm copy-character Boy boy
 *
 * If assetPrefix is omitted, it derives from characterId (e.g. NinjaRed -> ninja-red).
 */

/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("fs");
const path = require("path");

// Source assets live at the repo root (assets/), runtime assets in this app (public/).
const ASSETS_SRC = path.join(__dirname, "../../../assets/Actor/Characters");
const ASSETS_DEST = path.join(__dirname, "../public/assets/game");

function toAssetPrefix(name) {
  return name
    .replace(/([A-Z])/g, "-$1")
    .toLowerCase()
    .replace(/^-/, "");
}

function copyCharacter(characterId, assetPrefix) {
  const srcDir = path.join(ASSETS_SRC, characterId, "SeparateAnim");
  const prefix = assetPrefix ?? toAssetPrefix(characterId);

  if (!fs.existsSync(srcDir)) {
    console.error(`Character not found: ${srcDir}`);
    process.exit(1);
  }

  fs.mkdirSync(ASSETS_DEST, { recursive: true });

  const files = [
    ["Idle.png", `${prefix}-idle.png`],
    ["Walk.png", `${prefix}-walk.png`],
    ["Attack.png", `${prefix}-attack.png`],
  ];

  for (const [srcName, destName] of files) {
    const src = path.join(srcDir, srcName);
    const dest = path.join(ASSETS_DEST, destName);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, dest);
      console.log(`Copied ${srcName} -> ${destName}`);
    } else {
      console.warn(`Skipped ${srcName} (not found)`);
    }
  }

  console.log(`Done. Add to CHARACTER_REGISTRY: { id: "${characterId}", assetPrefix: "${prefix}" }`);
}

const characterId = process.argv[2];
const assetPrefix = process.argv[3];

if (!characterId) {
  console.error("Usage: pnpm copy-character <characterId> [assetPrefix]");
  console.error("Example: pnpm copy-character NinjaRed ninja-red");
  process.exit(1);
}

copyCharacter(characterId, assetPrefix);
