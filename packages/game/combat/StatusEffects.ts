/**
 * Damage-over-time, slow and stun effects on enemies. Phaser-free: the scene calls
 * `tick` every frame with the elapsed milliseconds and applies the damage it returns.
 */
export const STATUS_KINDS = ["burn", "poison", "bleed", "slow", "stun"] as const;
export type StatusKind = (typeof STATUS_KINDS)[number];

export interface StatusRule {
  /** Damage per tick per stack (0 for slow). */
  readonly damagePerTick: number;
  readonly tickMs: number;
  readonly durationMs: number;
  readonly maxStacks: number;
  /** Movement speed multiplier while active (1 = none). */
  readonly speedMultiplier: number;
}

export const STATUS_RULES: Readonly<Record<StatusKind, StatusRule>> = {
  burn: { damagePerTick: 1, tickMs: 500, durationMs: 2000, maxStacks: 1, speedMultiplier: 1 },
  poison: { damagePerTick: 0.5, tickMs: 400, durationMs: 3000, maxStacks: 5, speedMultiplier: 1 },
  bleed: { damagePerTick: 1, tickMs: 600, durationMs: 3000, maxStacks: 3, speedMultiplier: 1 },
  slow: { damagePerTick: 0, tickMs: 1000, durationMs: 1500, maxStacks: 1, speedMultiplier: 0.55 },
  /** Monsters stop moving and attacking (Monster.preUpdate); bosses only stop moving. */
  stun: { damagePerTick: 0, tickMs: 1500, durationMs: 1500, maxStacks: 1, speedMultiplier: 0 },
};

interface ActiveStatus {
  stacks: number;
  remainingMs: number;
  untilTickMs: number;
}

export interface StatusTick {
  readonly kind: StatusKind;
  readonly damage: number;
}

export class StatusEffectSet {
  private readonly active = new Map<StatusKind, ActiveStatus>();

  /** Apply (or refresh) an effect. Re-applying adds stacks up to the cap and resets the duration. */
  apply(kind: StatusKind, stacks = 1): void {
    const rule = STATUS_RULES[kind];
    const existing = this.active.get(kind);
    if (existing === undefined) {
      this.active.set(kind, {
        stacks: Math.min(rule.maxStacks, stacks),
        remainingMs: rule.durationMs,
        untilTickMs: rule.tickMs,
      });
      return;
    }
    existing.stacks = Math.min(rule.maxStacks, existing.stacks + stacks);
    existing.remainingMs = rule.durationMs;
  }

  has(kind: StatusKind): boolean {
    return this.active.has(kind);
  }

  /** Any effect at all (Opportunist). */
  hasAny(): boolean {
    return this.active.size > 0;
  }

  stacks(kind: StatusKind): number {
    return this.active.get(kind)?.stacks ?? 0;
  }

  /** Product of every active speed multiplier. */
  speedMultiplier(): number {
    let multiplier = 1;
    for (const kind of this.active.keys()) multiplier *= STATUS_RULES[kind].speedMultiplier;
    return multiplier;
  }

  /** Advance time; returns damage dealt by each effect that ticked. */
  tick(deltaMs: number): StatusTick[] {
    const ticks: StatusTick[] = [];
    for (const [kind, status] of this.active) {
      const rule = STATUS_RULES[kind];
      let elapsed = Math.min(deltaMs, status.remainingMs);
      status.remainingMs -= deltaMs;
      while (elapsed >= status.untilTickMs) {
        elapsed -= status.untilTickMs;
        status.untilTickMs = rule.tickMs;
        if (rule.damagePerTick > 0) {
          ticks.push({ kind, damage: rule.damagePerTick * status.stacks });
        }
      }
      status.untilTickMs -= elapsed;
      if (status.remainingMs <= 0) this.active.delete(kind);
    }
    return ticks;
  }

  clear(): void {
    this.active.clear();
  }
}
