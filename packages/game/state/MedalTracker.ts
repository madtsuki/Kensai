import type { RoomType } from "../shared/dungeon/types";
import { CHAIN_MEDALS, MEDAL_RULES, RAMPAGE_MEDALS, type MedalEvent, type MedalId } from "../shared/medals";

export interface KillMoment {
  readonly atMs: number;
  /** Player health / max health at the moment of the kill. */
  readonly healthRatio: number;
}

export interface RoomClearMoment {
  readonly atMs: number;
  readonly roomType: RoomType;
  /** The room has enemy waves (peaceful rooms earn nothing). */
  readonly fighting: boolean;
  readonly damageTaken: number;
}

/**
 * Turns kills, damage, dodges and room clears into medals. Pure and
 * clock-free: callers pass the run clock. Kill chains are per room (a room
 * clear ends the chain), rampage streaks run across rooms until damage.
 */
export class MedalTracker {
  private chainKills = 0;
  private lastKillAtMs = Number.NEGATIVE_INFINITY;
  private killsSinceDamage = 0;
  private lastDodgeAtMs = Number.NEGATIVE_INFINITY;

  onKill(kill: KillMoment): MedalEvent[] {
    const earned: MedalId[] = [];
    this.chainKills = kill.atMs - this.lastKillAtMs <= MEDAL_RULES.chainWindowMs ? this.chainKills + 1 : 1;
    this.lastKillAtMs = kill.atMs;
    for (const tier of CHAIN_MEDALS) {
      if (this.chainKills === tier.kills) earned.push(tier.medal);
    }

    this.killsSinceDamage += 1;
    for (const medal of RAMPAGE_MEDALS) {
      if (this.killsSinceDamage === MEDAL_RULES.rampageKills[medal]) earned.push(medal);
    }

    if (kill.healthRatio > 0 && kill.healthRatio < MEDAL_RULES.lastBreathHealthRatio) earned.push("last_breath");
    if (kill.atMs - this.lastDodgeAtMs <= MEDAL_RULES.shadowStrikeWindowMs) {
      earned.push("shadow_strike");
      // One shadow strike per dodge.
      this.lastDodgeAtMs = Number.NEGATIVE_INFINITY;
    }
    return earned.map((medal) => ({ medal, atMs: kill.atMs }));
  }

  /** Damage that got through (a shield charge absorbing a hit is not damage). */
  onDamaged(): void {
    this.killsSinceDamage = 0;
  }

  onDodge(atMs: number): void {
    this.lastDodgeAtMs = atMs;
  }

  onRoomClear(clear: RoomClearMoment): MedalEvent[] {
    this.chainKills = 0;
    this.lastKillAtMs = Number.NEGATIVE_INFINITY;
    if (!clear.fighting || clear.damageTaken > 0) return [];
    return [{ medal: clear.roomType === "boss" ? "flawless_boss" : "untouchable", atMs: clear.atMs }];
  }
}
