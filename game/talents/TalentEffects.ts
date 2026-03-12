import type { GameState } from "../state/GameState";
import { getTalentDefinition, type TalentId } from "../config/talents";

/** Returns speed multiplier (1 + swift value). Base is 1. */
export function getPlayerSpeedMultiplier(gameState: GameState): number {
  const rank = gameState.getTalentRank("swift");
  const value = getTalentDefinition("swift").getValue(rank);
  return 1 + value;
}

/** Returns shoot chance values for triple_shot and omnidirectional_burst. */
export function getShootChances(gameState: {
  getTalentRank(id: TalentId): number;
}): { triple_shot: number; omnidirectional_burst: number } {
  const tripleRank = gameState.getTalentRank("triple_shot");
  const omniRank = gameState.getTalentRank("omnidirectional_burst");
  return {
    triple_shot: getTalentDefinition("triple_shot").getValue(tripleRank),
    omnidirectional_burst: getTalentDefinition("omnidirectional_burst").getValue(
      omniRank
    ),
  };
}

/** Returns extra health bars from extra_health talent. */
export function getMaxHealthModifier(gameState: {
  getTalentRank(id: TalentId): number;
}): number {
  const rank = gameState.getTalentRank("extra_health");
  return getTalentDefinition("extra_health").getValue(rank);
}

/** Immediate effects when a talent is spent (e.g. extra_health heals). */
export function onTalentSpent(
  id: TalentId,
  gameState: GameState,
  prevRank: number,
  newRank: number
): void {
  if (id === "extra_health") {
    const def = getTalentDefinition("extra_health");
    const healthGain = def.getValue(newRank) - def.getValue(prevRank);
    gameState.heal(healthGain);
  }
}
