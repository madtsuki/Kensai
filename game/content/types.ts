import type { NINJA_ADVENTURE_FRAME_LAYOUT } from "../config/CharacterConfig";
import type { StatId } from "../core/stats";

/** Frame layout for character spritesheets. Reuses Ninja Adventure standard. */
export type FrameLayout = typeof NINJA_ADVENTURE_FRAME_LAYOUT;

/** Base stats and assets for any playable hero */
export interface HeroProfile {
  readonly id: string;
  readonly displayName: string;
  readonly description?: string;
  readonly assetPath: string;
  readonly frameLayout?: FrameLayout;
  readonly stats: {
    readonly speed: number;
    readonly maxHealth: number;
    readonly projectileDamage: number;
  };
  /** Overrides for the stat pipeline (see core/stats.ts). */
  readonly baseStats?: Readonly<Partial<Record<StatId, number>>>;
  /** Phaser texture key for this hero's projectile. Loaded in BootScene. */
  readonly projectileTextureKey: string;
  /** Asset path under /assets/ for the projectile image. */
  readonly projectileAssetPath: string;
  /** Placeholder for future talent IDs or ability keys. Do not wire until AbilityProfile exists. */
  readonly abilities?: readonly string[];
}

export type EnemyBehavior = "chase" | "patrol" | "flee";

/** Base stats and assets for any enemy (monsters only for now) */
export interface EnemyProfile {
  readonly id: string;
  readonly displayName: string;
  readonly textureKey: string;
  readonly assetPath: string;
  readonly frameConfig?: { readonly width: number; readonly height: number };
  /** For monsters using single image (e.g. Slime.png) instead of SpriteSheet.png */
  readonly assetFileName?: string;
  readonly stats: {
    readonly baseHp: number;
    readonly speed: number;
    readonly damage: number;
    readonly points: number;
  };
  readonly behavior: EnemyBehavior;
  readonly spawnWeight?: number;
}
