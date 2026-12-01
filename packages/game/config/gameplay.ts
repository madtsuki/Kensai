export const W = 1280;
export const H = 800;
export const TILE_SIZE = 16;
export const PLAYER_SPEED = 200;
export const PROJECTILE_SPEED = 400;
export const ENEMY_SPEED = 80;

/** Player starts with this much health. Game over when it reaches 0. */
export const PLAYER_MAX_HEALTH = 3;

/** Duration (ms) of invincibility after taking damage. Prevents instant death from one enemy. */
export const PLAYER_INVINCIBILITY_MS = 1500;

/** Combat feel tuning (Phase 2). */
export const COMBAT_TUNING = {
  hitStopMs: 45,
  critHitStopMs: 70,
  playerHurtHitStopMs: 90,
  shakeOnCrit: { durationMs: 90, intensity: 0.004 },
  shakeOnHurt: { durationMs: 160, intensity: 0.008 },
  enemyKnockbackMs: 140,
  dodgeDurationMs: 220,
  dodgeInvulnerabilityMs: 280,
  dodgeSpeedMultiplier: 2.6,
  rangedProjectileLifetimeMs: 900,
  enemyProjectileLifetimeMs: 2500,
  playerDeathDelayMs: 650,
  playerProjectilePoolSize: 60,
  enemyProjectilePoolSize: 80,
  /** A room's enemies appear: the player can't be hurt for this long, so nothing lands on spawn. */
  roomEntryGraceMs: 1000,
  /** A planned enemy never appears closer than this to the player (px); it takes the farthest marker instead. */
  minSpawnDistance: 110,
  /**
   * Melee rewards (why get close): a slash staggers what it hits (no contact
   * damage, its windup is cancelled), cuts enemy shots out of the air, and the
   * combo's finisher gives a short window of i-frames.
   */
  melee: {
    staggerMs: 450,
    finisherInvulnerabilityMs: 300,
    parriesProjectiles: true,
  },
} as const;
