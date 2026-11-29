import type * as Phaser from "phaser";
import { EventBus } from "../EventBus";
import { MEDAL_TOAST_STYLE } from "../config/ui";
import type { SfxKey } from "../config/audio";
import { medalIconKey } from "../content/medalIcons";
import { getAudioManager } from "../services/AudioManager";
import { MEDALS, type MedalId, type MedalRarity } from "../shared/medals";

const RARITY_SFX: Readonly<Record<MedalRarity, SfxKey>> = {
  common: "medal",
  rare: "medalRare",
  legendary: "medalLegendary",
};

interface Toast {
  readonly container: Phaser.GameObjects.Container;
  slot: number;
}

/**
 * Medal popups on the left edge, above the bottom of the screen: the medal's
 * art pops in with a flash ring and its name slides out beside it. New medals
 * appear at the bottom and push older ones up; the oldest drops out past the limit.
 */
export class MedalToast {
  private readonly toasts: Toast[] = [];

  constructor(private readonly scene: Phaser.Scene) {
    EventBus.on("medal-earned", this.onMedal);
  }

  private onMedal = (medalId: MedalId): void => {
    const medal = MEDALS[medalId];
    const style = MEDAL_TOAST_STYLE;
    getAudioManager(this.scene)?.playSfx(RARITY_SFX[medal.rarity]);

    while (this.toasts.length >= style.maxVisible) {
      const oldest = this.toasts.shift();
      if (oldest !== undefined) this.remove(oldest);
    }
    for (const toast of this.toasts) {
      toast.slot += 1;
      this.scene.tweens.add({ targets: toast.container, y: this.slotY(toast.slot), duration: style.inMs });
    }

    const color = style.rarityColors[medal.rarity];
    const half = style.iconFrame / 2;
    const frame = this.scene.add.rectangle(0, 0, style.iconFrame, style.iconFrame, style.background, style.backgroundAlpha).setStrokeStyle(2, color);
    const icon = this.scene.add.image(0, 0, medalIconKey(medalId)).setScale(style.iconScale);
    const ring = this.scene.add.circle(0, 0, half, color, 0).setStrokeStyle(3, color, 1);
    const label = this.scene.add
      .text(half + style.labelGap, 0, medal.name.toUpperCase(), {
        fontFamily: style.fontFamily,
        fontSize: style.fontSize,
        color: style.rarityTextColors[medal.rarity],
        stroke: "#000000",
        strokeThickness: 3,
      })
      .setOrigin(0, 0.5)
      .setAlpha(0);
    const container = this.scene.add
      .container(style.left + half, this.slotY(0), [frame, icon, ring, label])
      .setScrollFactor(0)
      .setDepth(style.depth)
      .setScale(1.8)
      .setAlpha(0);
    const toast: Toast = { container, slot: 0 };
    this.toasts.push(toast);

    // Pop in big and settle, flash a ring outward, then slide the name out.
    this.scene.tweens.add({ targets: container, scale: 1, alpha: 1, duration: style.inMs, ease: "Back.easeOut" });
    this.scene.tweens.add({ targets: ring, scale: 1.9, alpha: 0, duration: style.inMs * 3, ease: "Quad.easeOut" });
    label.x -= style.labelSlide;
    this.scene.tweens.add({ targets: label, x: label.x + style.labelSlide, alpha: 1, delay: style.inMs * 0.6, duration: style.inMs, ease: "Quad.easeOut" });
    this.scene.tweens.add({
      targets: container,
      alpha: 0,
      x: container.x - style.labelSlide,
      delay: style.inMs + style.holdMs,
      duration: style.outMs,
      onComplete: () => {
        const index = this.toasts.indexOf(toast);
        if (index >= 0) this.toasts.splice(index, 1);
        this.remove(toast);
      },
    });
  };

  private slotY(slot: number): number {
    return this.scene.scale.height - MEDAL_TOAST_STYLE.bottom - slot * MEDAL_TOAST_STYLE.spacing;
  }

  private remove(toast: Toast): void {
    this.scene.tweens.killTweensOf(toast.container);
    for (const child of toast.container.list) this.scene.tweens.killTweensOf(child);
    toast.container.destroy();
  }

  destroy(): void {
    EventBus.removeListener("medal-earned", this.onMedal);
    for (const toast of this.toasts) this.remove(toast);
    this.toasts.length = 0;
  }
}
