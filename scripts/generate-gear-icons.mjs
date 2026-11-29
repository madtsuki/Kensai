// Draws Kensai's own armor icons (helmet, chest, gloves, boots) as 16x16 pixel
// art into apps/website/public/assets/Items/Armor/. Each armor base in
// packages/game/shared/loot/catalog.ts has one icon: a slot shape in a
// material palette. Run: node scripts/generate-gear-icons.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

const OUTPUT_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "apps", "website", "public", "assets", "Items", "Armor");

// Shapes: "." transparent, "o" outline, "d" dark, "m" mid, "l" light, "a" accent.
const SHAPES = {
  helmet: [
    "................",
    "................",
    ".....oooooo.....",
    "....ollllmmo....",
    "...olmmmmmmdo...",
    "..olmmmmmmmmdo..",
    "..olmmmmmmmmdo..",
    "..oaaaaaaaaaao..",
    "..olmmmmmmmmdo..",
    "..olmoooooomdo..",
    "..olmo....omdo..",
    "..olmo....omdo..",
    "..oomo....omoo..",
    "....oo....oo....",
    "................",
    "................",
  ],
  chest: [
    "................",
    "..ooo......ooo..",
    ".olmmo....ommdo.",
    ".olmmmoooommmdo.",
    ".olmmmmmmmmmmdo.",
    "..olmmmaammmdo..",
    "...olmmaammdo...",
    "...olmmmmmmdo...",
    "...oaaaaaaaao...",
    "...olmmmmmmdo...",
    "...olmmmmmmdo...",
    "...olmmmmmmdo...",
    "...oaaaaaaaao...",
    "....oooooooo....",
    "................",
    "................",
  ],
  gloves: [
    "................",
    "......o.o.o.....",
    ".....olololo....",
    ".....olmlmlmo...",
    ".....olmlmlmo...",
    "..oo.olmmmmmo...",
    ".olmoolmmmmmo...",
    ".olmmolmmmmdo...",
    "..olmmmmmmmdo...",
    "...olmmmmmdo....",
    "...oaaaaaaao....",
    "...olmmmmmdo....",
    "...oaaaaaaao....",
    "....ooooooo.....",
    "................",
    "................",
  ],
  boots: [
    "................",
    "................",
    "....oooooo......",
    "....oaaaaao.....",
    "....olmmmdo.....",
    "....olmmmdo.....",
    "....olmmmdo.....",
    "....olmmmdo.....",
    "....olmmmdoo....",
    "....olmmmmmdoo..",
    "...olmmmmmmmmdo.",
    "...olmmmmmmmmdo.",
    "...oddddddddddo.",
    "....oooooooooo..",
    "................",
    "................",
  ],
};

// Material palettes: outline, dark, mid, light, accent.
const PALETTES = {
  iron: { o: "#1b1d2a", d: "#4a5061", m: "#7d8597", l: "#c4cad6", a: "#c8a24a" },
  leather: { o: "#22140c", d: "#5a3620", m: "#8a5a34", l: "#c08a58", a: "#3e2a1c" },
  cloth: { o: "#1a1430", d: "#3b2f6b", m: "#5f4fa8", l: "#9c8ee0", a: "#d9455f" },
  lacquer: { o: "#200a0e", d: "#6b1622", m: "#a32634", l: "#e0505a", a: "#e8c35a" },
  jade: { o: "#0a1f19", d: "#1f5c4a", m: "#2f8c70", l: "#6fd1ad", a: "#e8e8ff" },
  gold: { o: "#2a1a05", d: "#8a5f12", m: "#c8961e", l: "#f2d36b", a: "#5a3a8a" },
  // Named uniques.
  oni: { o: "#120406", d: "#3a0a12", m: "#8c1020", l: "#ff3b4e", a: "#ffd23f" },
  shadow: { o: "#05040c", d: "#17122e", m: "#2b2150", l: "#6a52b8", a: "#ff2e88" },
  dragon: { o: "#1a0c02", d: "#7a2e06", m: "#d4610f", l: "#ffb347", a: "#39ff14" },
  wind: { o: "#04161a", d: "#0f4a55", m: "#1f8fa3", l: "#8ef0ff", a: "#e8e8ff" },
  // Mythics.
  tengu: { o: "#14020a", d: "#5c0a2e", m: "#c21858", l: "#ff5fa2", a: "#ffd23f" },
};

// One icon per armor base: [file name, shape, palette]. Keep in step with catalog.ts.
const ICONS = [
  ["IronHelm", "helmet", "iron"],
  ["Hood", "helmet", "cloth"],
  ["Kabuto", "helmet", "lacquer"],
  ["Lamellar", "chest", "lacquer"],
  ["Gi", "chest", "cloth"],
  ["Plate", "chest", "iron"],
  ["Tekko", "gloves", "iron"],
  ["Wraps", "gloves", "cloth"],
  ["Gauntlets", "gloves", "gold"],
  ["Tabi", "boots", "cloth"],
  ["Greaves", "boots", "iron"],
  ["Sandals", "boots", "jade"],
  ["OniKabuto", "helmet", "oni"],
  ["ShadowGi", "chest", "shadow"],
  ["DragonClaws", "gloves", "dragon"],
  ["WindTabi", "boots", "wind"],
  ["TenguMask", "helmet", "tengu"],
];

function hexToRgba(hex) {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255, 255];
}

const CRC_TABLE = Array.from({ length: 256 }, (unused, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 255] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function encodePng(rows, palette) {
  const height = rows.length;
  const width = rows[0].length;
  const raw = Buffer.alloc(height * (width * 4 + 1));
  rows.forEach((row, rowIndex) => {
    const offset = rowIndex * (width * 4 + 1);
    raw[offset] = 0;
    [...row].forEach((symbol, column) => {
      const rgba = symbol === "." ? [0, 0, 0, 0] : hexToRgba(palette[symbol]);
      raw.set(rgba, offset + 1 + column * 4);
    });
  });
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

mkdirSync(OUTPUT_DIR, { recursive: true });
for (const [name, shape, paletteName] of ICONS) {
  writeFileSync(join(OUTPUT_DIR, `${name}.png`), encodePng(SHAPES[shape], PALETTES[paletteName]));
}
console.log(`Wrote ${ICONS.length} icons to ${OUTPUT_DIR}`);
