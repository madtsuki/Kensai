import type { NINJA_ADVENTURE_FRAME_LAYOUT } from "../config/CharacterConfig";
import type { StatId } from "../core/stats";

/** Frame layout for character spritesheets. Reuses Ninja Adventure standard. */
export type FrameLayout = typeof NINJA_ADVENTURE_FRAME_LAYOUT;

export const ATTACK_STYLES = ["melee", "ranged"] as const;
export type AttackStyle = (typeof ATTACK_STYLES)[number];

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
  /**
   * The hero's one attack, on the attack button: "melee" swings the combo, "ranged" throws.
   * Heroes have no secondary ability; the secondary button does nothing.
   */
  readonly attackStyle: AttackStyle;
  /** Talent tree this hero levels through (content/talents.ts). Defaults to the ninja tree. */
  readonly talentTreeId?: string;
  /** Placeholder for future talent IDs or ability keys. Do not wire until AbilityProfile exists. */
  readonly abilities?: readonly string[];
}

/**
 * Enemy archetypes drive the AI state machine (combat/EnemyBrain.ts):
 * - chaser: walks at the player, melee on contact range
 * - charger: telegraphs, then dashes in a straight line
 * - shooter: keeps distance and fires projectiles
 * - summoner: keeps distance and spawns minions
 * - tank: slow, high HP, heavy melee with knockback resistance
 */
export const ENEMY_ARCHETYPES = ["chaser", "charger", "shooter", "summoner", "tank"] as const;
export type EnemyArchetype = (typeof ENEMY_ARCHETYPES)[number];

export interface EnemyProjectileConfig {
  readonly textureKey: string;
  readonly speed: number;
  readonly damage: number;
  /** Projectiles per volley, spread evenly over `spread` radians. */
  readonly count: number;
  readonly spread: number;
}

export interface EnemyAttackConfig {
  /** Distance at which the enemy starts its telegraph. */
  readonly range: number;
  readonly windupMs: number;
  /** How long the attack itself lasts (dash duration, swing). */
  readonly activeMs: number;
  readonly recoverMs: number;
  readonly cooldownMs: number;
  readonly dashSpeed?: number;
  readonly projectile?: EnemyProjectileConfig;
  readonly summon?: { readonly enemyId: string; readonly count: number; readonly maxAlive: number };
}

/** Base stats and assets for any enemy */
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
    /** Contact / melee damage. */
    readonly damage: number;
    readonly points: number;
  };
  readonly archetype: EnemyArchetype;
  readonly attack: EnemyAttackConfig;
  /** Distance at which an idle enemy notices the player. */
  readonly noticeRange: number;
  /** 0 = full knockback, 1 = immune. */
  readonly knockbackResistance: number;
  readonly xp: number;
  readonly goldDrop: { readonly min: number; readonly max: number };
  readonly souls: number;
  readonly spawnWeight?: number;
}
