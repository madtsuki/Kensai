import type { EnemyAttackConfig, EnemyArchetype } from "../content/types";

/**
 * Phaser-free enemy AI state machine:
 *   idle -> notice -> chase | keepDistance -> telegraph -> attack -> recover -> (chase | keepDistance)
 * The Monster entity turns the returned intent into movement and attacks.
 */
export type BrainState =
  | "idle"
  | "notice"
  | "chase"
  | "keepDistance"
  | "telegraph"
  | "attack"
  | "recover";

export type BrainIntent =
  | { readonly kind: "stop" }
  | { readonly kind: "moveToward" }
  | { readonly kind: "moveAway" }
  | { readonly kind: "strafe"; readonly direction: 1 | -1 }
  | { readonly kind: "telegraph" }
  | { readonly kind: "dash" }
  | { readonly kind: "melee" }
  | { readonly kind: "shoot" }
  | { readonly kind: "summon" };

export interface BrainInput {
  readonly now: number;
  readonly distanceToPlayer: number;
  /** Summoners only: false when the minion cap is reached. */
  readonly canSummon?: boolean;
}

export interface BrainOutput {
  readonly state: BrainState;
  readonly intent: BrainIntent;
  /** True on the single update where the attack begins (fire projectile, spawn minions, start dash). */
  readonly attackStarted: boolean;
}

export interface BrainConfig {
  readonly archetype: EnemyArchetype;
  readonly attack: EnemyAttackConfig;
  readonly noticeRange: number;
}

export const NOTICE_DURATION_MS = 300;
/** The enemy gives up once the player is this many times further than its notice range. */
export const LOSE_INTEREST_FACTOR = 1.6;
/** Ranged archetypes back off when the player is closer than this fraction of attack range. */
export const KEEP_AWAY_FRACTION = 0.5;

const RANGED_ARCHETYPES: ReadonlySet<EnemyArchetype> = new Set(["shooter", "summoner"]);

export function isRangedArchetype(archetype: EnemyArchetype): boolean {
  return RANGED_ARCHETYPES.has(archetype);
}

function attackIntent(archetype: EnemyArchetype): BrainIntent {
  switch (archetype) {
    case "charger":
      return { kind: "dash" };
    case "shooter":
      return { kind: "shoot" };
    case "summoner":
      return { kind: "summon" };
    case "chaser":
    case "tank":
      return { kind: "melee" };
    default: {
      const exhaustiveCheck: never = archetype;
      throw new Error(`Unhandled archetype: ${String(exhaustiveCheck)}`);
    }
  }
}

export class EnemyBrain {
  private current: BrainState = "idle";
  private enteredAt = 0;
  private cooldownReadyAt = 0;
  private strafeDirection: 1 | -1;
  /** Hunting enemies always know where the player is and never lose interest. */
  private hunting = false;

  constructor(
    private readonly config: BrainConfig,
    /** Initial strafe direction, from the run's "ai" stream. */
    strafeDirection: 1 | -1 = 1
  ) {
    this.strafeDirection = strafeDirection;
  }

  get state(): BrainState {
    return this.current;
  }

  /** Force a state, e.g. "notice" when the enemy is hit while idle. */
  alert(now: number): void {
    if (this.current === "idle") this.enter("notice", now);
  }

  /**
   * A melee hit cancels a windup or an attack in progress: straight to recover,
   * with the attack's cooldown started, so a staggered enemy doesn't swing back at once.
   */
  interrupt(now: number): void {
    if (this.current !== "telegraph" && this.current !== "attack") return;
    this.cooldownReadyAt = now + this.config.attack.cooldownMs;
    this.enter("recover", now);
  }

  /** Track the player regardless of distance (arena spawns, summons). */
  hunt(now: number): void {
    this.hunting = true;
    this.alert(now);
  }

  /** The game was frozen (pause, talents) for `ms`: timers carry on where they stopped. */
  shiftTime(ms: number): void {
    this.enteredAt += ms;
    this.cooldownReadyAt += ms;
  }

  private enter(state: BrainState, now: number): void {
    this.current = state;
    this.enteredAt = now;
  }

  private engagedState(): BrainState {
    return isRangedArchetype(this.config.archetype) ? "keepDistance" : "chase";
  }

  private canStartAttack(input: BrainInput): boolean {
    if (input.now < this.cooldownReadyAt) return false;
    if (input.distanceToPlayer > this.config.attack.range) return false;
    if (this.config.archetype === "summoner" && input.canSummon === false) return false;
    return true;
  }

  update(input: BrainInput): BrainOutput {
    const { now, distanceToPlayer } = input;
    const { attack, noticeRange } = this.config;
    const elapsed = now - this.enteredAt;

    switch (this.current) {
      case "idle":
        if (distanceToPlayer <= noticeRange) this.enter("notice", now);
        return this.output({ kind: "stop" });

      case "notice":
        if (elapsed >= NOTICE_DURATION_MS) this.enter(this.engagedState(), now);
        return this.output({ kind: "stop" });

      case "chase":
      case "keepDistance": {
        if (!this.hunting && distanceToPlayer > noticeRange * LOSE_INTEREST_FACTOR) {
          this.enter("idle", now);
          return this.output({ kind: "stop" });
        }
        if (this.canStartAttack(input)) {
          this.enter("telegraph", now);
          return this.output({ kind: "telegraph" });
        }
        return this.output(this.movementIntent(distanceToPlayer));
      }

      case "telegraph":
        if (elapsed >= attack.windupMs) {
          this.enter("attack", now);
          return { state: this.current, intent: attackIntent(this.config.archetype), attackStarted: true };
        }
        return this.output({ kind: "telegraph" });

      case "attack":
        if (elapsed >= attack.activeMs) {
          this.cooldownReadyAt = now + attack.cooldownMs;
          this.enter("recover", now);
          return this.output({ kind: "stop" });
        }
        // Chargers keep dashing for the whole active window; others hold still.
        return this.output(this.config.archetype === "charger" ? { kind: "dash" } : { kind: "stop" });

      case "recover":
        if (elapsed >= attack.recoverMs) {
          this.strafeDirection = this.strafeDirection === 1 ? -1 : 1;
          this.enter(this.engagedState(), now);
        }
        return this.output({ kind: "stop" });

      default: {
        const exhaustiveCheck: never = this.current;
        throw new Error(`Unhandled brain state: ${String(exhaustiveCheck)}`);
      }
    }
  }

  private movementIntent(distanceToPlayer: number): BrainIntent {
    if (!isRangedArchetype(this.config.archetype)) return { kind: "moveToward" };
    const range = this.config.attack.range;
    if (distanceToPlayer < range * KEEP_AWAY_FRACTION) return { kind: "moveAway" };
    if (distanceToPlayer > range) return { kind: "moveToward" };
    return { kind: "strafe", direction: this.strafeDirection };
  }

  private output(intent: BrainIntent): BrainOutput {
    return { state: this.current, intent, attackStarted: false };
  }
}
