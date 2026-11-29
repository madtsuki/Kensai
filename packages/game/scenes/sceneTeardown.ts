/** Phaser.Scenes.Events.SHUTDOWN and DESTROY (string values, so this file stays Phaser-free and testable). */
export const SCENE_SHUTDOWN_EVENT = "shutdown";
export const SCENE_DESTROY_EVENT = "destroy";

/** Why the scene is going away: stopped/restarted, or the whole game destroyed (other scenes and the scene manager may already be gone). */
export type SceneTeardownReason = "shutdown" | "destroy";

interface SceneEvents {
  once(event: string, listener: () => void): unknown;
  off(event: string, listener: () => void): unknown;
}

/**
 * Run `cleanup` once when the scene stops: on SHUTDOWN (scene stopped or
 * restarted) or DESTROY (the whole game destroyed, e.g. React unmounting the
 * game page, which never emits SHUTDOWN). Without the DESTROY path, listeners
 * on the global EventBus outlive the game and fire into dead scenes.
 */
export function onSceneTeardown(scene: { readonly events: SceneEvents }, cleanup: (reason: SceneTeardownReason) => void): void {
  let done = false;
  const run = (reason: SceneTeardownReason): void => {
    if (done) return;
    done = true;
    scene.events.off(SCENE_SHUTDOWN_EVENT, onShutdown);
    scene.events.off(SCENE_DESTROY_EVENT, onDestroy);
    cleanup(reason);
  };
  const onShutdown = (): void => run("shutdown");
  const onDestroy = (): void => run("destroy");
  scene.events.once(SCENE_SHUTDOWN_EVENT, onShutdown);
  scene.events.once(SCENE_DESTROY_EVENT, onDestroy);
}
