import type * as Phaser from "phaser";
import { RunState } from "../state/RunState";
import { getAudioManager } from "../services/AudioManager";
import { HUD_FONT_FAMILY, HUD_LABEL_COLOR, HUD_VALUE_COLOR } from "../config/ui";
import { augmentIconKey, getAugment, RARITY_COLORS, type AugmentDefinition } from "../content/augments";
import { OverlayKit } from "./OverlayKit";

export interface DraftOverlayCallbacks {
  onPick: (augmentId: string | null) => void;
  onReroll: () => void;
}

const CARD_WIDTH = 190;
const CARD_HEIGHT = 230;
const CARD_GAP = 20;

function toHex(color: number): string {
  return `#${color.toString(16).padStart(6, "0")}`;
}

/** Pick 1 of up to 3 augments. Skipping is allowed. */
export class DraftOverlay {
  private readonly kit: OverlayKit;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly callbacks: DraftOverlayCallbacks
  ) {
    this.kit = new OverlayKit(scene, 230);
  }

  show(augmentIds: readonly string[], title: string, canReroll = false): void {
    this.kit.clear();
    getAudioManager(this.scene)?.playSfx("roundComplete");
    const augments = augmentIds.map(getAugment).filter((augment): augment is AugmentDefinition => augment !== undefined);
    const width = Math.max(3, augments.length) * (CARD_WIDTH + CARD_GAP) + 60;
    const height = CARD_HEIGHT + 150;
    const { left, top } = this.kit.card(width, height, 0xb35cff);
    const centerX = left + width / 2;
    this.kit.label(centerX, top + 30, title.toUpperCase(), "11px", "#b35cff").setLetterSpacing(4);
    this.kit.label(centerX, top + 54, "Choose an augment", "14px", HUD_VALUE_COLOR);

    const rowWidth = augments.length * CARD_WIDTH + (augments.length - 1) * CARD_GAP;
    augments.forEach((augment, index) => {
      const x = centerX - rowWidth / 2 + index * (CARD_WIDTH + CARD_GAP) + CARD_WIDTH / 2;
      this.renderCard(augment, x, top + 84 + CARD_HEIGHT / 2);
    });

    if (canReroll) {
      const reroll = this.kit.label(centerX - 120, top + height - 26, "Reroll (watch ad)", "11px", "#ffd23f");
      reroll.setInteractive({ useHandCursor: true });
      reroll.on("pointerdown", () => this.callbacks.onReroll());
    }
    const skip = this.kit.label(canReroll ? centerX + 120 : centerX, top + height - 26, "Skip", "11px", HUD_LABEL_COLOR);
    skip.setInteractive({ useHandCursor: true });
    skip.on("pointerdown", () => this.callbacks.onPick(null));
  }

  private renderCard(augment: AugmentDefinition, x: number, y: number): void {
    const color = RARITY_COLORS[augment.rarity];
    const stacks = RunState.get().getAugmentStacks(augment.id);
    const background = this.kit.add(
      this.scene.add.rectangle(x, y, CARD_WIDTH, CARD_HEIGHT, 0x13131f, 1).setStrokeStyle(2, color).setInteractive({ useHandCursor: true })
    );
    background.on("pointerover", () => background.setFillStyle(0x1c1c2e, 1));
    background.on("pointerout", () => background.setFillStyle(0x13131f, 1));
    background.on("pointerdown", () => {
      getAudioManager(this.scene)?.playSfx("menuAccept");
      this.callbacks.onPick(augment.id);
    });

    this.kit.add(this.scene.add.image(x, y - 66, augmentIconKey(augment.icon)).setScale(3));
    this.kit.label(x, y - 18, augment.name, "14px", toHex(color));
    this.kit.label(x, y + 2, augment.rarity.toUpperCase(), "8px", HUD_LABEL_COLOR);
    this.kit.add(
      this.scene.add
        .text(x, y + 30, augment.description, {
          fontSize: "11px",
          color: HUD_VALUE_COLOR,
          fontFamily: HUD_FONT_FAMILY,
          align: "center",
          wordWrap: { width: CARD_WIDTH - 24 },
        })
        .setOrigin(0.5, 0)
    );
    this.kit.label(x, y + CARD_HEIGHT / 2 - 18, `${stacks}/${augment.maxStacks} · ${augment.tags.join(", ")}`, "8px", HUD_LABEL_COLOR);
  }

  hide(): void {
    this.kit.clear();
  }

  destroy(): void {
    this.kit.clear();
  }
}
