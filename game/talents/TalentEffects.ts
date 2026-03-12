import type { GameState } from "../state/GameState";
import { getTalentDefinition, type TalentId } from "../config/talents";

/** Returns speed multiplier (1 + swift value). Base is 1. */
export function getPlayerSpeedMultiplier(gameState: GameState): number {
  return 1 + gameState.getTalentValue("swift");
}

/** Returns shoot chance values for triple_shot and omnidirectional_burst. */
export function getShootChances(gameState: {
  getTalentValue(id: TalentId): number;
}): { triple_shot: number; omnidirectional_burst: number } {
  return {
    triple_shot: gameState.getTalentValue("triple_shot"),
    omnidirectional_burst: gameState.getTalentValue("omnidirectional_burst"),
  };
}

/** Returns extra health bars from extra_health talent. */
export function getMaxHealthModifier(gameState: {
  getTalentValue(id: TalentId): number;
}): number {
  return gameState.getTalentValue("extra_health");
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
