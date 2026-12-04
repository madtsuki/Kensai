import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import type { CSSProperties, ReactNode } from "react";
import sharp from "sharp";

/**
 * Open Graph images (link previews on Discord, X, Slack, …), drawn with `next/og`
 * in the site's neon arcade look: synthwave sun, grid floor, scanlines and the
 * game's own sprites, upscaled with nearest-neighbor so the pixels stay crisp.
 * Each `opengraph-image.tsx` picks a title and one of the `OgArt` scenes.
 */

export const OG_SIZE = { width: 1200, height: 630 } as const;
export const OG_CONTENT_TYPE = "image/png";

const COLORS = {
  background: "#0a0614",
  pink: "#ff2e88",
  cyan: "#22e3ff",
  yellow: "#ffd23f",
  green: "#3dff8a",
  ink: "#f4ecff",
  dim: "#b9a8d9",
} as const;

const HORIZON_Y = 430;

/**
 * `public/assets` of the website. Builds and Vercel run from the app folder; `next dev
 * apps/website` (the repo's launch config) runs from the repo root.
 */
const ASSETS_DIR = [
  path.join(process.cwd(), "public", "assets"),
  path.join(process.cwd(), "apps", "website", "public", "assets"),
].find((candidate) => existsSync(candidate)) ?? path.join(process.cwd(), "public", "assets");

function assetPath(relative: string): string {
  return path.join(ASSETS_DIR, relative);
}

interface SpriteImage {
  readonly src: string;
  readonly width: number;
  readonly height: number;
}

interface FrameRegion {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** One frame of a sheet, scaled by a whole number with hard pixel edges. */
async function sprite(relative: string, scale: number, region?: FrameRegion): Promise<SpriteImage> {
  const source = sharp(await readFile(assetPath(relative)));
  const metadata = await source.metadata();
  const frame = region ?? { left: 0, top: 0, width: metadata.width ?? 16, height: metadata.height ?? 16 };
  const width = frame.width * scale;
  const height = frame.height * scale;
  const buffer = await source
    .extract(frame)
    .resize(width, height, { kernel: "nearest" })
    .png()
    .toBuffer();
  return { src: `data:image/png;base64,${buffer.toString("base64")}`, width, height };
}

/** Hero sheets in `SeparateAnim` hold one 16×16 frame per facing; column 0 faces the viewer. */
function heroFrame(column: number): FrameRegion {
  return { left: column * 16, top: 0, width: 16, height: 16 };
}

function svgDataUrl(svg: string): string {
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

/** Synthwave sun: a yellow-to-pink disc cut by widening stripes toward the horizon. */
function sunSvg(): string {
  const radius = 190;
  const stripes = Array.from(Array(6).keys(), (index) => {
    const top = radius + 30 + index * 26;
    const thickness = 4 + index * 3;
    return `<rect x="0" y="${top}" width="${radius * 2}" height="${thickness}" fill="black"/>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${radius * 2}" height="${radius * 2}">
    <defs>
      <linearGradient id="sun" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${COLORS.yellow}"/>
        <stop offset="0.55" stop-color="#ff7a4d"/>
        <stop offset="1" stop-color="${COLORS.pink}"/>
      </linearGradient>
      <mask id="cuts"><rect width="100%" height="100%" fill="white"/>${stripes}</mask>
    </defs>
    <circle cx="${radius}" cy="${radius}" r="${radius}" fill="url(#sun)" mask="url(#cuts)"/>
  </svg>`;
}

/** Perspective grid floor below the horizon, fading toward it. */
function gridSvg(): string {
  const { width, height } = OG_SIZE;
  const floorHeight = height - HORIZON_Y;
  const vanishX = width / 2;
  const rays = Array.from(Array(31).keys(), (index) => {
    const bottomX = vanishX + (index - 15) * 140;
    return `<line x1="${vanishX}" y1="0" x2="${bottomX}" y2="${floorHeight}"/>`;
  }).join("");
  const rows = Array.from(Array(9).keys(), (index) => {
    const depth = (index + 1) / 9;
    const rowY = floorHeight * depth * depth;
    return `<line x1="0" y1="${rowY.toFixed(1)}" x2="${width}" y2="${rowY.toFixed(1)}"/>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${floorHeight}">
    <defs>
      <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${COLORS.pink}" stop-opacity="0.1"/>
        <stop offset="1" stop-color="${COLORS.pink}" stop-opacity="0.75"/>
      </linearGradient>
      <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#2a0f3d"/>
        <stop offset="1" stop-color="${COLORS.background}"/>
      </linearGradient>
    </defs>
    <rect width="100%" height="100%" fill="url(#floor)"/>
    <g stroke="url(#fade)" stroke-width="2">${rays}${rows}</g>
    <line x1="0" y1="1" x2="${width}" y2="1" stroke="${COLORS.cyan}" stroke-width="3"/>
  </svg>`;
}

/** CRT scanlines and a vignette over the whole card. */
function scanlinesSvg(): string {
  const { width, height } = OG_SIZE;
  const lines = Array.from(Array(Math.ceil(height / 4)).keys(), (index) =>
    `<rect x="0" y="${index * 4}" width="${width}" height="1"/>`,
  ).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <defs>
      <radialGradient id="vignette" cx="0.5" cy="0.5" r="0.75">
        <stop offset="0.6" stop-color="black" stop-opacity="0"/>
        <stop offset="1" stop-color="black" stop-opacity="0.65"/>
      </radialGradient>
    </defs>
    <g fill="black" fill-opacity="0.18">${lines}</g>
    <rect width="100%" height="100%" fill="url(#vignette)"/>
  </svg>`;
}

/** The scene on the right half of the card. */
export type OgArt = "home" | "game" | "heroes" | "items";

interface OgImageOptions {
  readonly eyebrow: string;
  readonly title: string;
  readonly subtitle: string;
  readonly chips: readonly string[];
  readonly art: OgArt;
}

function SpriteImg({ image, style }: { readonly image: SpriteImage; readonly style?: CSSProperties }) {
  // eslint-disable-next-line @next/next/no-img-element -- rendered by Satori, not the browser
  return <img src={image.src} width={image.width} height={image.height} alt="" style={style} />;
}

/** Floor shadow under a sprite standing on the grid. */
function Shadow({ width }: { readonly width: number }) {
  return (
    <div
      style={{
        width,
        height: Math.round(width * 0.14),
        marginTop: -Math.round(width * 0.06),
        borderRadius: "50%",
        background: "rgba(0, 0, 0, 0.55)",
      }}
    />
  );
}

function Standing({ image, shadow = 0.8 }: { readonly image: SpriteImage; readonly shadow?: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
      <SpriteImg image={image} />
      <Shadow width={Math.round(image.width * shadow)} />
    </div>
  );
}

function Label({ text, color }: { readonly text: string; readonly color: string }) {
  return (
    <div
      style={{
        display: "flex",
        marginTop: 14,
        padding: "6px 12px",
        border: `3px solid ${color}`,
        background: "rgba(10, 6, 20, 0.85)",
        color,
        fontSize: 16,
      }}
    >
      {text}
    </div>
  );
}

async function homeArt(): Promise<ReactNode> {
  const [ninja, hero, samurai] = await Promise.all([
    sprite("Actor/Characters/NinjaDark/SeparateAnim/Idle.png", 9, heroFrame(0)),
    sprite("Actor/Characters/Hero/SeparateAnim/Idle.png", 9, heroFrame(0)),
    sprite("Actor/Boss/GiantRedSamurai/Idle.png", 5, { left: 0, top: 0, width: 96, height: 48 }),
  ]);
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
      <Standing image={samurai} shadow={0.5} />
      <div style={{ display: "flex", width: 500, justifyContent: "space-between", marginTop: -70 }}>
        <Standing image={ninja} />
        <Standing image={hero} />
      </div>
    </div>
  );
}

async function gameArt(): Promise<ReactNode> {
  const [slime, samurai, cyclop] = await Promise.all([
    sprite("Actor/Boss/GiantSlime/Idle.png", 3, { left: 0, top: 0, width: 62, height: 52 }),
    sprite("Actor/Boss/GiantRedSamurai/Idle.png", 3, { left: 0, top: 0, width: 96, height: 48 }),
    sprite("Actor/Boss/DemonCyclop/Idle.png", 3, { left: 0, top: 0, width: 50, height: 50 }),
  ]);
  // One boss per campaign floor, in order.
  return (
    <div style={{ display: "flex", alignItems: "flex-end" }}>
      <Standing image={slime} shadow={0.7} />
      {/* The samurai's frame is mostly sword reach: let it overlap its neighbors. */}
      <div style={{ display: "flex", margin: "0 -60px 40px" }}>
        <Standing image={samurai} shadow={0.45} />
      </div>
      <Standing image={cyclop} shadow={0.7} />
    </div>
  );
}

async function heroesArt(): Promise<ReactNode> {
  const [ninja, hero, ninjaFace, heroFace] = await Promise.all([
    sprite("Actor/Characters/NinjaDark/SeparateAnim/Idle.png", 12, heroFrame(0)),
    sprite("Actor/Characters/Hero/SeparateAnim/Idle.png", 12, heroFrame(0)),
    sprite("Actor/Characters/NinjaDark/Faceset.png", 2),
    sprite("Actor/Characters/Hero/Faceset.png", 2),
  ]);
  const card = (body: SpriteImage, face: SpriteImage, name: string, role: string, color: string) => (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", position: "relative" }}>
      <SpriteImg
        image={face}
        style={{ position: "absolute", top: -20, right: -30, border: `3px solid ${color}`, background: COLORS.background }}
      />
      <Standing image={body} />
      <Label text={name} color={color} />
      <div style={{ display: "flex", marginTop: 6, color: COLORS.dim, fontFamily: "VT323", fontSize: 28 }}>{role}</div>
    </div>
  );
  return (
    <div style={{ display: "flex", gap: 56, alignItems: "flex-end" }}>
      {card(ninja, ninjaFace, "SHADOW NINJA", "RANGED", COLORS.cyan)}
      {card(hero, heroFace, "HERO", "MELEE", COLORS.pink)}
    </div>
  );
}

const CODEX_ICONS = [
  { file: "Items/Weapons/Katana/Sprite.png", color: COLORS.yellow },
  { file: "Items/Armor/OniKabuto.png", color: COLORS.pink },
  { file: "Items/Armor/ShadowGi.png", color: COLORS.cyan },
  { file: "Items/Armor/DragonClaws.png", color: "#b56bff" },
  { file: "Items/Armor/WindTabi.png", color: COLORS.green },
  { file: "Items/Treasure/GoldCup.png", color: COLORS.yellow },
] as const;

async function itemsArt(): Promise<ReactNode> {
  const icons = await Promise.all(CODEX_ICONS.map((icon) => sprite(icon.file, icon.file.includes("Katana") ? 6 : 5)));
  return (
    <div style={{ display: "flex", flexWrap: "wrap", width: 480, gap: 24, justifyContent: "center" }}>
      {icons.map((image, index) => {
        const color = CODEX_ICONS[index]?.color ?? COLORS.cyan;
        return (
          <div
            key={index}
            style={{
              display: "flex",
              width: 136,
              height: 136,
              alignItems: "center",
              justifyContent: "center",
              border: `4px solid ${color}`,
              background: "rgba(10, 6, 20, 0.85)",
              boxShadow: `0 0 24px ${color}`,
            }}
          >
            <SpriteImg image={image} />
          </div>
        );
      })}
    </div>
  );
}

function artFor(art: OgArt): Promise<ReactNode> {
  switch (art) {
    case "home":
      return homeArt();
    case "game":
      return gameArt();
    case "heroes":
      return heroesArt();
    case "items":
      return itemsArt();
    default: {
      const exhaustiveCheck: never = art;
      throw new Error(`Unhandled art: ${String(exhaustiveCheck)}`);
    }
  }
}

/** Text drawn by the art scenes, so the font subsets include it. */
const SCENE_TEXT = ["SHADOW NINJA", "HERO", "RANGED", "MELEE"];

interface OgFont {
  readonly name: string;
  readonly data: ArrayBuffer | Buffer;
  readonly style: "normal";
  readonly weight: 400;
}

/**
 * The site's fonts (app/layout.tsx), fetched as TrueType subsets from Google Fonts: Satori
 * reads TTF but not the woff2 next/font serves. Images render at build time; if Google
 * can't be reached, both families fall back to the Ninja Adventure pack's pixel font.
 */
async function googleFont(family: string, text: string): Promise<ArrayBuffer> {
  const query = `family=${family.replaceAll(" ", "+")}&text=${encodeURIComponent(text)}`;
  const css = await (await fetch(`https://fonts.googleapis.com/css2?${query}`)).text();
  const url = /src: url\((.+?)\) format\('(?:opentype|truetype)'\)/.exec(css)?.[1];
  if (!url) throw new Error(`No TrueType source for ${family}`);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Font download failed for ${family}: ${response.status}`);
  return response.arrayBuffer();
}

async function loadFonts(texts: readonly string[]): Promise<OgFont[]> {
  const text = Array.from(new Set(texts.join(""))).join("");
  const families = ["Press Start 2P", "VT323"] as const;
  try {
    const data = await Promise.all(families.map((family) => googleFont(family, text)));
    return families.map((name, index) => ({ name, data: data[index] ?? new ArrayBuffer(0), style: "normal", weight: 400 }));
  } catch {
    const fallback = await readFile(assetPath("Ui/Font/NormalFont.ttf"));
    return families.map((name) => ({ name, data: fallback, style: "normal", weight: 400 }));
  }
}

/** Renders a 1200×630 neon card: title on the left, sprites on the right. */
export async function renderOgImage({ eyebrow, title, subtitle, chips, art }: OgImageOptions): Promise<ImageResponse> {
  const [fonts, scene] = await Promise.all([loadFonts([eyebrow, title, subtitle, ...chips, ...SCENE_TEXT]), artFor(art)]);
  // Press Start 2P glyphs are square: keep the title inside the 560px column.
  const titleSize = Math.min(96, Math.floor(560 / title.length));

  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          position: "relative",
          width: "100%",
          height: "100%",
          background: `radial-gradient(circle at 18% 20%, #3a0d3f 0%, ${COLORS.background} 55%)`,
          fontFamily: "Press Start 2P",
          color: COLORS.ink,
        }}
      >
        <SpriteImg
          image={{ src: svgDataUrl(sunSvg()), width: 380, height: 380 }}
          style={{ position: "absolute", left: 770, top: HORIZON_Y - 300, opacity: 0.9 }}
        />
        <SpriteImg
          image={{ src: svgDataUrl(gridSvg()), width: OG_SIZE.width, height: OG_SIZE.height - HORIZON_Y }}
          style={{ position: "absolute", left: 0, top: HORIZON_Y }}
        />

        <div
          style={{
            display: "flex",
            position: "absolute",
            right: 40,
            bottom: 70,
            width: 520,
            justifyContent: "center",
            alignItems: "flex-end",
          }}
        >
          {scene}
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            position: "absolute",
            left: 70,
            top: 70,
            width: 560,
          }}
        >
          <div
            style={{
              display: "flex",
              alignSelf: "flex-start",
              padding: "8px 14px",
              border: `3px solid ${COLORS.cyan}`,
              color: COLORS.cyan,
              fontSize: 18,
              background: "rgba(10, 6, 20, 0.7)",
            }}
          >
            {eyebrow}
          </div>
          <div
            style={{
              display: "flex",
              marginTop: 26,
              fontSize: titleSize,
              lineHeight: 1,
              color: COLORS.pink,
              textShadow: `6px 6px 0 ${COLORS.cyan}, 0 0 30px ${COLORS.pink}, 0 0 60px ${COLORS.pink}`,
            }}
          >
            {title}
          </div>
          <div style={{ display: "flex", marginTop: 34, fontFamily: "VT323", fontSize: 44, lineHeight: 1.1, color: COLORS.ink }}>
            {subtitle}
          </div>
        </div>

        <div style={{ display: "flex", position: "absolute", left: 70, bottom: 56, gap: 14 }}>
          {chips.map((chip, index) => {
            const color = [COLORS.yellow, COLORS.green, COLORS.cyan][index % 3] ?? COLORS.yellow;
            return (
              <div
                key={chip}
                style={{
                  display: "flex",
                  padding: "8px 14px",
                  border: `3px solid ${color}`,
                  color,
                  fontSize: 16,
                  background: "rgba(10, 6, 20, 0.85)",
                }}
              >
                {chip}
              </div>
            );
          })}
        </div>

        <SpriteImg
          image={{ src: svgDataUrl(scanlinesSvg()), width: OG_SIZE.width, height: OG_SIZE.height }}
          style={{ position: "absolute", left: 0, top: 0 }}
        />
      </div>
    ),
    {
      ...OG_SIZE,
      fonts,
    },
  );
}
