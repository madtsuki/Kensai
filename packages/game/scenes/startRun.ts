import type * as Phaser from "phaser";
import { DEFAULT_RUN_START, type RunMode, type RunStartOptions } from "../services/ApiService";
import type { Loadout } from "../shared/loot/items";
import { getPlatform } from "../platform";
import { MetaState } from "../state/MetaState";
import { isHeroUnlocked, STARTER_HERO_IDS } from "../shared/meta";

export interface DungeonSceneData {
  /** Server run id; null when offline (no score submission). */
  runId: string | null;
  /** Seed from the server (or a local one when offline). */
  seed?: string;
  /** Floor 1's seed from the server; offline runs generate floors from `seed`. */
  floorSeed?: string;
  /** True when moving to the next floor of the same run (keeps RunState). */
  continueRun?: boolean;
  /** Hero to play; defaults to the selected hero in MetaState. */
  heroId?: string;
  mode?: RunMode;
  /** Difficulty tier the server accepted; offline runs are tier 1. */
  tier?: number;
  /** Equipped items as the server copied them onto the run; offline runs have none. */
  loadout?: Loadout;
  /** Talent path picked in hero select; defaults to the hero's spec in MetaState. */
  spec?: string;
}

/** Tier, the hero's equipped items and talent spec for a run, from MetaState; daily runs never take gear. */
export function runStartOptions(mode: RunMode, heroId: string, spec: string): RunStartOptions {
  if (mode === "daily") return { ...DEFAULT_RUN_START, spec };
  const meta = MetaState.get();
  return { tier: meta.getSelectedTier(), loadout: meta.getEquippedLoadoutIds(heroId), spec };
}

/**
 * Register the run with the server (which picks the seed) and only then start
 * DungeonScene, so the scene's create() never has to await anything. A failed
 * request still starts the run offline, just without submission, tier or gear.
 */
export async function startRun(scene: Phaser.Scene, heroId?: string, mode: RunMode = "standard"): Promise<void> {
  const meta = MetaState.get();
  const requested = heroId ?? meta.getSelectedHeroId() ?? STARTER_HERO_IDS[0] ?? "NinjaDark";
  // A stored choice can be stale (e.g. a new guest on a device that picked a locked hero).
  const chosenHero = isHeroUnlocked(requested, meta.getUnlocks()) ? requested : STARTER_HERO_IDS[0] ?? "NinjaDark";
  const spec = meta.getSpec(chosenHero);
  let data: DungeonSceneData = { runId: null, heroId: chosenHero, mode, spec };
  try {
    const run = await getPlatform().startRun(chosenHero, mode, runStartOptions(mode, chosenHero, spec));
    if (run !== null) {
      data = {
        runId: run.runId,
        seed: run.seed,
        floorSeed: run.floorSeed,
        heroId: chosenHero,
        mode,
        tier: run.tier,
        loadout: run.loadout,
        spec,
      };
    }
  } catch (error) {
    console.warn("Could not start a server run; playing offline", error);
  }
  scene.scene.start("DungeonScene", data);
}
