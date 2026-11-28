import * as Phaser from "phaser";
import { DAMAGE_NUMBER_STYLE } from "../config/ui";

const POOL_SIZE = 40;

/** Pooled floating damage numbers in world space. */
export class DamageNumbers {
  private readonly pool: Phaser.GameObjects.Text[] = [];
  private nextIndex = 0;

  constructor(private readonly scene: Phaser.Scene) {
    for (let index = 0; index < POOL_SIZE; index += 1) {
      const text = scene.add
        .text(0, 0, "", {
          fontFamily: DAMAGE_NUMBER_STYLE.fontFamily,
          fontSize: DAMAGE_NUMBER_STYLE.fontSize,
          color: DAMAGE_NUMBER_STYLE.color,
          stroke: DAMAGE_NUMBER_STYLE.stroke,
          strokeThickness: 3,
        })
        .setOrigin(0.5, 1)
        .setDepth(200)
        .setVisible(false);
      this.pool.push(text);
    }
  }

  show(x: number, y: number, amount: number, kind: "normal" | "crit" | "player"): void {
    const text = this.pool[this.nextIndex];
    this.nextIndex = (this.nextIndex + 1) % this.pool.length;
    if (text === undefined) return;
    this.scene.tweens.killTweensOf(text);

    const color =
      kind === "crit" ? DAMAGE_NUMBER_STYLE.critColor : kind === "player" ? DAMAGE_NUMBER_STYLE.playerColor : DAMAGE_NUMBER_STYLE.color;
    text
      .setText(kind === "crit" ? `${Math.round(amount)}!` : String(Math.round(amount * 10) / 10))
      .setColor(color)
      .setScale(kind === "crit" ? 1.35 : 1)
      .setPosition(x, y)
      .setAlpha(1)
      .setVisible(true);

    this.scene.tweens.add({
      targets: text,
      y: y - 26,
      alpha: 0,
      duration: 650,
      ease: "Cubic.easeOut",
      onComplete: () => text.setVisible(false),
    });
  }

  destroy(): void {
    for (const text of this.pool) text.destroy();
    this.pool.length = 0;
  }
}
