import * as Phaser from "phaser";

import { LOOT_STYLE } from "../config/ui";
import { itemIconKey } from "../shared/loot/catalog";
import type { ItemRoll } from "../shared/loot/items";

/**
 * A piece of gear lying in the dungeon: its icon, glowing in its rarity's
 * color over a pulsing halo (a light beam for epic and legendary). It hops out
 * of the enemy that carried it, can't be picked up for a moment so the player
 * sees it land, then is picked up by walking over it.
 */
export class WorldItem extends Phaser.GameObjects.Container {
  readonly item: ItemRoll;
  private readonly armedAt: number;
  private readonly floorY: number;

  constructor(scene: Phaser.Scene, item: ItemRoll, fromX: number, fromY: number, toX: number, toY: number) {
    super(scene, fromX, fromY);
    const style = LOOT_STYLE.world;
    const color = LOOT_STYLE.rarityColors[item.rarity];
    this.item = item;
    this.floorY = toY;
    this.armedAt = scene.time.now + style.armMs;

    const halo = scene.add.ellipse(0, 4, style.haloRadius[item.rarity] * 2, style.haloRadius[item.rarity], color, style.haloAlpha.max);
    halo.setBlendMode(Phaser.BlendModes.ADD);
    this.add(halo);

    const beamHeight = style.beamHeight[item.rarity];
    if (beamHeight > 0) {
      const beam = scene.add
        .rectangle(0, 4 - beamHeight / 2, style.beamWidth, beamHeight, color, style.beamAlpha)
        .setBlendMode(Phaser.BlendModes.ADD);
      this.add(beam);
      scene.tweens.add({ targets: beam, alpha: style.beamAlpha / 3, duration: style.pulseMs, yoyo: true, repeat: -1 });
    }

    const icon = scene.add.image(0, 0, itemIconKey(item.baseId));
    icon.setScale(style.iconSize / Math.max(icon.width, icon.height, 1));
    icon.preFX?.addGlow(color, style.glowStrength[item.rarity], 0, false, 0.1, 12);
    this.add(icon);

    scene.add.existing(this);
    this.setDepth(style.depth);

    scene.tweens.add({
      targets: halo,
      alpha: style.haloAlpha.min,
      scaleX: 0.85,
      duration: style.pulseMs,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });
    // Hop out of the enemy in an arc, then bob in place.
    scene.tweens.add({ targets: this, x: toX, duration: style.popMs, ease: "Quad.easeOut" });
    scene.tweens.add({
      targets: this,
      y: { from: fromY, to: toY },
      duration: style.popMs,
      ease: (progress: number) => progress - Math.sin(progress * Math.PI) * 0.9,
      onComplete: () => {
        if (!this.active) return;
        scene.tweens.add({
          targets: icon,
          y: -style.bobPixels,
          duration: style.bobMs,
          yoyo: true,
          repeat: -1,
          ease: "Sine.easeInOut",
        });
      },
    });
  }

  /** Point the item rests on (its tween may still be moving it there). */
  get restY(): number {
    return this.floorY;
  }

  canPickUp(now: number): boolean {
    return now >= this.armedAt;
  }

  override destroy(fromScene?: boolean): void {
    this.scene?.tweens.killTweensOf(this);
    for (const child of this.list) this.scene?.tweens.killTweensOf(child);
    super.destroy(fromScene);
  }
}
