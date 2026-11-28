import type * as Phaser from "phaser";
import { getSettings } from "@kensai/settings/settings";
import { TELEGRAPH_TINT } from "../config/ui";

const HIGH_CONTRAST_TINT = 0xffffff;

/**
 * Shows an enemy is about to attack. Color alone is not enough for colorblind
 * players, so a "!" shape always appears above the enemy; the high-contrast
 * setting also swaps the orange tint for a pulsing white.
 */
export class TelegraphMarker {
  private mark: Phaser.GameObjects.Text | null = null;
  private pulse: Phaser.Tweens.Tween | null = null;
  private readonly highContrast = getSettings().highContrastTelegraphs;

  constructor(private readonly target: Phaser.GameObjects.Sprite) {}

  show(): void {
    if (this.mark !== null) return;
    const scene = this.target.scene;
    this.target.setTint(this.highContrast ? HIGH_CONTRAST_TINT : TELEGRAPH_TINT);
    this.mark = scene.add
      .text(this.target.x, this.target.y - this.target.displayHeight / 2 - 4, "!", {
        fontFamily: "monospace",
        fontSize: this.highContrast ? "18px" : "14px",
        fontStyle: "bold",
        color: this.highContrast ? "#ffffff" : "#ffb347",
        stroke: "#000000",
        strokeThickness: 4,
      })
      .setOrigin(0.5, 1)
      .setDepth(20);
    if (this.highContrast) {
      this.pulse = scene.tweens.add({ targets: this.target, alpha: 0.45, duration: 110, yoyo: true, repeat: -1 });
    }
  }

  /** Keep the mark above the moving enemy. */
  follow(): void {
    this.mark?.setPosition(this.target.x, this.target.y - this.target.displayHeight / 2 - 4);
  }

  hide(): void {
    if (this.mark === null) return;
    this.mark.destroy();
    this.mark = null;
    this.pulse?.remove();
    this.pulse = null;
    this.target.setAlpha(1);
    this.target.clearTint();
  }
}
