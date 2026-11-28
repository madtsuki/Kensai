import * as Phaser from "phaser";
import { getSettings } from "@kensai/settings/settings";

/** Arcade physics timeScale while hit-stop is active (higher = slower). */
const HIT_STOP_TIME_SCALE = 25;

/**
 * Hit feedback: hit-stop, screen shake, sprite flashes.
 * Hit-stop slows physics instead of pausing it, so it never fights the pause menu.
 */
export class Feedback {
  private hitStopTimer: Phaser.Time.TimerEvent | null = null;
  private readonly screenShakeEnabled: boolean;

  constructor(private readonly scene: Phaser.Scene) {
    this.screenShakeEnabled = getSettings().screenShake;
  }

  hitStop(durationMs: number): void {
    const world = this.scene.physics.world;
    if (world === null) return;
    world.timeScale = HIT_STOP_TIME_SCALE;
    this.hitStopTimer?.remove(false);
    this.hitStopTimer = this.scene.time.delayedCall(durationMs, () => {
      if (this.scene.physics.world !== null) this.scene.physics.world.timeScale = 1;
      this.hitStopTimer = null;
    });
  }

  shake(durationMs: number, intensity: number): void {
    if (!this.screenShakeEnabled) return;
    this.scene.cameras.main.shake(durationMs, intensity);
  }

  /** Solid-color flash (white for enemy hits, red for player hurt). */
  flash(target: Phaser.GameObjects.Sprite, color = 0xffffff, durationMs = 70): void {
    target.setTintFill(color);
    this.scene.time.delayedCall(durationMs, () => {
      if (target.active) target.clearTint();
    });
  }

  /** Called on scene shutdown, when physics may already be torn down. */
  destroy(): void {
    this.hitStopTimer?.remove(false);
    this.hitStopTimer = null;
    const world: Phaser.Physics.Arcade.World | null = this.scene.physics?.world ?? null;
    if (world !== null) world.timeScale = 1;
  }
}
