import type { BossPhase } from "../combat/BossBrain";
import type { FloorTheme } from "../shared/dungeon/types";

export interface BossSheet {
  readonly file: string;
  readonly frameWidth: number;
  readonly frameHeight: number;
  readonly frames: number;
}

export interface BossDefinition {
  readonly id: string;
  readonly name: string;
  readonly assetPath: string;
  readonly idle: BossSheet;
  readonly walk?: BossSheet;
  readonly faceset: string;
  readonly baseHp: number;
  readonly speed: number;
  readonly contactDamage: number;
  readonly displayScale: number;
  readonly points: number;
  readonly xp: number;
  readonly souls: number;
  readonly phases: readonly BossPhase[];
}

export const BOSSES: readonly BossDefinition[] = [
  {
    id: "giant_slime",
    name: "Giant Slime",
    assetPath: "Actor/Boss/GiantSlime",
    idle: { file: "Idle.png", frameWidth: 62, frameHeight: 52, frames: 5 },
    faceset: "Faceset.png",
    baseHp: 70,
    speed: 55,
    contactDamage: 1,
    displayScale: 1.4,
    points: 400,
    xp: 30,
    souls: 10,
    phases: [
      {
        fromHpFraction: 1,
        restMs: 1100,
        moveSpeedMultiplier: 1,
        patterns: [
          { kind: "slam", radius: 80, damage: 1, windupMs: 900, activeMs: 200, recoverMs: 600 },
          { kind: "fan", count: 6, spread: Math.PI * 2, speed: 140, damage: 1, volleys: 1, windupMs: 500, activeMs: 100, recoverMs: 500 },
        ],
      },
      {
        // Splits when hurt: three slimes join the fight.
        fromHpFraction: 0.5,
        restMs: 800,
        moveSpeedMultiplier: 1.3,
        onEnterSummon: { enemyId: "slime", count: 3 },
        patterns: [
          { kind: "slam", radius: 95, damage: 1, windupMs: 750, activeMs: 200, recoverMs: 500 },
          { kind: "fan", count: 10, spread: Math.PI * 2, speed: 150, damage: 1, volleys: 2, windupMs: 450, activeMs: 500, recoverMs: 500 },
          { kind: "summon", enemyId: "slime", count: 2, windupMs: 600, activeMs: 100, recoverMs: 600 },
        ],
      },
    ],
  },
  {
    id: "giant_red_samurai",
    name: "Red Samurai",
    assetPath: "Actor/Boss/GiantRedSamurai",
    // Sheets are 6 frames of 96x48 (the old 72px slicing cut frames in half).
    idle: { file: "Idle.png", frameWidth: 96, frameHeight: 48, frames: 6 },
    walk: { file: "Walk.png", frameWidth: 96, frameHeight: 48, frames: 6 },
    faceset: "Faceset.png",
    baseHp: 90,
    speed: 75,
    contactDamage: 1,
    displayScale: 1.1,
    points: 600,
    xp: 45,
    souls: 15,
    phases: [
      {
        fromHpFraction: 1,
        restMs: 900,
        moveSpeedMultiplier: 1,
        // A swordsman: lunges that end in a burst of slashes, and walls of
        // blades with a gap to find. No spirals (that is the Cyclop's).
        patterns: [
          { kind: "dash", speed: 420, endSlash: { count: 8, speed: 140, damage: 1 }, windupMs: 650, activeMs: 420, recoverMs: 600 },
          { kind: "wave", width: 9, spacing: 16, gap: 2, speed: 150, damage: 1, waves: 2, windupMs: 550, activeMs: 900, recoverMs: 500 },
        ],
      },
      {
        // Enraged: lunge twice in a row, then denser, faster blade walls.
        fromHpFraction: 0.5,
        restMs: 600,
        moveSpeedMultiplier: 1.25,
        patterns: [
          { kind: "dash", speed: 500, endSlash: { count: 10, speed: 150, damage: 1 }, windupMs: 500, activeMs: 380, recoverMs: 300 },
          { kind: "dash", speed: 520, endSlash: { count: 12, speed: 160, damage: 1 }, windupMs: 300, activeMs: 380, recoverMs: 500 },
          { kind: "wave", width: 11, spacing: 15, gap: 2, speed: 175, damage: 1, waves: 3, windupMs: 450, activeMs: 1100, recoverMs: 450 },
          { kind: "fan", count: 5, spread: Math.PI / 4, speed: 240, damage: 1, volleys: 3, windupMs: 350, activeMs: 600, recoverMs: 500 },
        ],
      },
    ],
  },
  {
    id: "demon_cyclop",
    name: "Demon Cyclop",
    assetPath: "Actor/Boss/DemonCyclop",
    idle: { file: "Idle.png", frameWidth: 50, frameHeight: 50, frames: 5 },
    walk: { file: "Walk.png", frameWidth: 50, frameHeight: 50, frames: 6 },
    faceset: "Faceset.png",
    baseHp: 120,
    speed: 50,
    contactDamage: 2,
    displayScale: 1.6,
    points: 1000,
    xp: 60,
    souls: 25,
    phases: [
      {
        fromHpFraction: 1,
        restMs: 1000,
        moveSpeedMultiplier: 1,
        patterns: [
          // The "laser sweep": a dense rotating stream.
          { kind: "spiral", arms: 2, speed: 190, damage: 1, fireEveryMs: 90, turnRate: 1.6, windupMs: 700, activeMs: 2000, recoverMs: 700 },
          { kind: "fan", count: 7, spread: Math.PI / 2.5, speed: 200, damage: 1, volleys: 2, windupMs: 500, activeMs: 450, recoverMs: 500 },
        ],
      },
      {
        fromHpFraction: 0.6,
        restMs: 800,
        moveSpeedMultiplier: 1.1,
        onEnterSummon: { enemyId: "cyclope", count: 2 },
        patterns: [
          { kind: "spiral", arms: 3, speed: 200, damage: 1, fireEveryMs: 90, turnRate: -1.9, windupMs: 600, activeMs: 2200, recoverMs: 600 },
          { kind: "summon", enemyId: "skull_blue", count: 3, windupMs: 700, activeMs: 100, recoverMs: 500 },
          { kind: "slam", radius: 110, damage: 2, windupMs: 900, activeMs: 200, recoverMs: 600 },
        ],
      },
      {
        fromHpFraction: 0.3,
        restMs: 500,
        moveSpeedMultiplier: 1.3,
        patterns: [
          { kind: "spiral", arms: 4, speed: 220, damage: 1, fireEveryMs: 80, turnRate: 2.4, windupMs: 500, activeMs: 2400, recoverMs: 500 },
          { kind: "fan", count: 12, spread: Math.PI * 2, speed: 210, damage: 1, volleys: 3, windupMs: 400, activeMs: 700, recoverMs: 400 },
          { kind: "slam", radius: 120, damage: 2, windupMs: 700, activeMs: 200, recoverMs: 500 },
        ],
      },
    ],
  },
];

const BOSSES_BY_ID = new Map(BOSSES.map((boss) => [boss.id, boss]));

export function getBoss(id: string): BossDefinition | undefined {
  return BOSSES_BY_ID.get(id);
}

export function isBossId(id: string): boolean {
  return BOSSES_BY_ID.has(id);
}

/** The boss guarding each floor theme. */
export const THEME_BOSSES: Readonly<Record<FloorTheme, string>> = {
  dungeon: "giant_slime",
  cavern: "giant_red_samurai",
  temple: "demon_cyclop",
};

export function bossTextureKey(boss: BossDefinition, sheet: "idle" | "walk"): string {
  return `boss-${boss.id}-${sheet}`;
}

export function bossFacesetKey(boss: BossDefinition): string {
  return `boss-${boss.id}-faceset`;
}
