import type * as Phaser from "phaser";
import { ApiService } from "../services/ApiService";

export interface MainSceneData {
  sessionId: string | null;
}

/**
 * Create a server session (if signed in) and only then start MainScene, so the
 * scene's create() never has to await anything. A failed or unauthenticated
 * request still starts the run, just without score submission.
 */
export async function startRun(scene: Phaser.Scene): Promise<void> {
  let sessionId: string | null = null;
  try {
    const session = await ApiService.createSession();
    sessionId = session?.sessionId ?? null;
  } catch (error) {
    console.warn("Could not create session; playing offline", error);
  }
  const data: MainSceneData = { sessionId };
  scene.scene.start("MainScene", data);
}
