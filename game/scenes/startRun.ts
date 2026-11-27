import type * as Phaser from "phaser";
import { ApiService } from "../services/ApiService";
import { MetaState } from "../state/MetaState";

export interface DungeonSceneData {
  sessionId: string | null;
  /** True when moving to the next floor of the same run (keeps RunState). */
  continueRun?: boolean;
  /** Hero to play; defaults to the selected hero in MetaState. */
  heroId?: string;
}

/**
 * Create a server session (if signed in) and only then start DungeonScene, so the
 * scene's create() never has to await anything. A failed or unauthenticated
 * request still starts the run, just without score submission.
 */
export async function startRun(scene: Phaser.Scene, heroId?: string): Promise<void> {
  let sessionId: string | null = null;
  try {
    const session = await ApiService.createSession();
    sessionId = session?.sessionId ?? null;
  } catch (error) {
    console.warn("Could not create session; playing offline", error);
  }
  const chosenHero = heroId ?? MetaState.get().getSelectedHeroId();
  const data: DungeonSceneData = { sessionId, ...(chosenHero !== null && { heroId: chosenHero }) };
  scene.scene.start("DungeonScene", data);
}
