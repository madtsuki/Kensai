import type * as Phaser from "phaser";
import { EventBus } from "../EventBus";
import { MEDAL_TOAST_STYLE } from "../config/ui";
import type { SfxKey } from "../config/audio";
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

/** Medal popups stacked under the HUD bar; a new one pushes the oldest out. */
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

    const label = this.scene.add
      .text(0, 0, medal.name.toUpperCase(), {
        fontFamily: style.fontFamily,
        fontSize: style.fontSize,
        color: style.rarityTextColors[medal.rarity],
      })
      .setOrigin(0.5);
    const width = label.width + style.paddingX * 2;
    const panel = this.scene.add
      .rectangle(0, 0, width, style.height, style.background, style.backgroundAlpha)
      .setStrokeStyle(1, style.rarityColors[medal.rarity]);
    const container = this.scene.add
      .container(this.scene.scale.width / 2, this.slotY(0), [panel, label])
      .setScrollFactor(0)
      .setDepth(style.depth)
      .setScale(0.6)
      .setAlpha(0);
    const toast: Toast = { container, slot: 0 };
    this.toasts.push(toast);

    this.scene.tweens.add({ targets: container, scale: 1, alpha: 1, duration: style.inMs, ease: "Back.easeOut" });
    this.scene.tweens.add({
      targets: container,
      alpha: 0,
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
    return MEDAL_TOAST_STYLE.top + slot * MEDAL_TOAST_STYLE.spacing;
  }

  private remove(toast: Toast): void {
    this.scene.tweens.killTweensOf(toast.container);
    toast.container.destroy();
  }

  destroy(): void {
    EventBus.removeListener("medal-earned", this.onMedal);
    for (const toast of this.toasts) this.remove(toast);
    this.toasts.length = 0;
  }
}
