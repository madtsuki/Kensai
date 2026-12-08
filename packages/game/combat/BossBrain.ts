/**
 * Phaser-free boss AI. A boss has phases (entered at HP thresholds); each phase
 * cycles through attack patterns: rest -> telegraph -> active -> recover -> rest.
 */

interface PatternTiming {
  readonly windupMs: number;
  readonly activeMs: number;
  readonly recoverMs: number;
}

export type BossPattern =
  | (PatternTiming & { readonly kind: "slam"; readonly radius: number; readonly damage: number })
  | (PatternTiming & {
      readonly kind: "dash";
      readonly speed: number;
      /** A ring of sword slashes released where the dash ends. */
      readonly endSlash?: { readonly count: number; readonly speed: number; readonly damage: number };
    })
  | (PatternTiming & {
      /** Walls of blades fired at the player, each with a gap to slip through. */
      readonly kind: "wave";
      /** Blades per wall, before the gap is cut out. */
      readonly width: number;
      /** Distance between neighbouring blades. */
      readonly spacing: number;
      /** Blades left out to make the gap. */
      readonly gap: number;
      readonly speed: number;
      readonly damage: number;
      readonly waves: number;
    })
  | (PatternTiming & {
      readonly kind: "fan";
      readonly count: number;
      readonly spread: number;
      readonly speed: number;
      readonly damage: number;
      readonly volleys: number;
    })
  | (PatternTiming & {
      readonly kind: "spiral";
      readonly arms: number;
      readonly speed: number;
      readonly damage: number;
      readonly fireEveryMs: number;
      /** Radians per second the spiral turns. */
      readonly turnRate: number;
    })
  | (PatternTiming & { readonly kind: "summon"; readonly enemyId: string; readonly count: number });

export type BossPatternKind = BossPattern["kind"];

export interface BossPhase {
  /** Phase starts once HP fraction drops to or below this (first phase uses 1). */
  readonly fromHpFraction: number;
  readonly patterns: readonly BossPattern[];
  /** Time spent walking between patterns. */
  readonly restMs: number;
  readonly moveSpeedMultiplier: number;
  /** Spawned once when the phase begins (e.g. the slime splitting). */
  readonly onEnterSummon?: { readonly enemyId: string; readonly count: number };
}

export type BossState = "rest" | "telegraph" | "active" | "recover";

export interface BossOutput {
  readonly state: BossState;
  readonly pattern: BossPattern | null;
  /** The phase index that just began this update, if any. */
  readonly enteredPhase: number | null;
  /** True on the update where the telegraph begins (lock targets, draw warnings). */
  readonly telegraphStarted: boolean;
  /** True on the update where the active part begins. */
  readonly activeStarted: boolean;
}

export class BossBrain {
  private phaseIndex = -1;
  private patternIndex = -1;
  private current: BossState = "rest";
  private enteredAt = 0;
  private pattern: BossPattern | null = null;

  constructor(private readonly phases: readonly BossPhase[]) {
    if (phases.length === 0) throw new Error("BossBrain needs at least one phase");
  }

  get phase(): BossPhase {
    const phase = this.phases[Math.max(0, this.phaseIndex)] ?? this.phases[0];
    if (phase === undefined) throw new Error("BossBrain: no phase");
    return phase;
  }

  get state(): BossState {
    return this.current;
  }

  /** Index of the phase matching an HP fraction (deepest threshold reached). */
  phaseForHp(hpFraction: number): number {
    let index = 0;
    this.phases.forEach((phase, candidate) => {
      if (hpFraction <= phase.fromHpFraction) index = candidate;
    });
    return index;
  }

  update(now: number, hpFraction: number): BossOutput {
    let enteredPhase: number | null = null;
    const targetPhase = this.phaseForHp(hpFraction);
    if (targetPhase > this.phaseIndex) {
      this.phaseIndex = targetPhase;
      this.patternIndex = -1;
      enteredPhase = targetPhase;
      // A new phase interrupts whatever was happening.
      this.enter("rest", now);
      this.pattern = null;
    }

    const elapsed = now - this.enteredAt;
    let telegraphStarted = false;
    let activeStarted = false;

    switch (this.current) {
      case "rest":
        if (elapsed >= this.phase.restMs) {
          const patterns = this.phase.patterns;
          this.patternIndex = (this.patternIndex + 1) % patterns.length;
          this.pattern = patterns[this.patternIndex] ?? null;
          if (this.pattern !== null) {
            this.enter("telegraph", now);
            telegraphStarted = true;
          }
        }
        break;
      case "telegraph":
        if (this.pattern !== null && elapsed >= this.pattern.windupMs) {
          this.enter("active", now);
          activeStarted = true;
        }
        break;
      case "active":
        if (this.pattern !== null && elapsed >= this.pattern.activeMs) this.enter("recover", now);
        break;
      case "recover":
        if (this.pattern === null || elapsed >= this.pattern.recoverMs) {
          this.enter("rest", now);
          this.pattern = null;
        }
        break;
      default: {
        const exhaustiveCheck: never = this.current;
        throw new Error(`Unhandled boss state: ${String(exhaustiveCheck)}`);
      }
    }

    return { state: this.current, pattern: this.pattern, enteredPhase, telegraphStarted, activeStarted };
  }

  /** Milliseconds since the current state began. */
  elapsedInState(now: number): number {
    return now - this.enteredAt;
  }

  /** The game was frozen (pause, talents) for `ms`: carry on where it stopped instead of skipping ahead. */
  shiftTime(ms: number): void {
    this.enteredAt += ms;
  }

  private enter(state: BossState, now: number): void {
    this.current = state;
    this.enteredAt = now;
  }
}
