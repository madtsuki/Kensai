import type * as Phaser from "phaser";
import { RunState } from "../state/RunState";
import { getAudioManager } from "../services/AudioManager";
import { DRAFT_OVERLAY_STYLE, HUD_FONT_FAMILY, HUD_LABEL_COLOR, HUD_VALUE_COLOR, NEON } from "../config/ui";
import { colorToHex, drawPanel } from "./neon";
import { augmentIconKey, getAugment, RARITY_COLORS, type AugmentDefinition } from "../content/augments";
import { OverlayKit } from "./OverlayKit";
import { PickGate } from "./pickGate";
import { uiSize } from "./phoneLayout";

export interface DraftOverlayCallbacks {
  onPick: (augmentId: string | null) => void;
  onReroll: () => void;
}

const CARD_WIDTH = uiSize(190);
const CARD_HEIGHT = uiSize(230);
const CARD_GAP = 20;

const SKIP_CHOICE = "skip";
const REROLL_CHOICE = "reroll";

type Choice = Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.AlphaSingle;

/**
 * Pick 1 of up to 3 augments. Skipping is allowed. Choices ignore input for a
 * short grace period and need a full press and release, so attack clicks in
 * flight when a room clears never pick (or skip) by accident.
 */
export class DraftOverlay {
  private readonly kit: OverlayKit;
  private readonly gate = new PickGate(0, DRAFT_OVERLAY_STYLE.inputGraceMs);
  private choices: Choice[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly callbacks: DraftOverlayCallbacks
  ) {
    this.kit = new OverlayKit(scene, 230);
  }

  show(augmentIds: readonly string[], title: string, canReroll = false): void {
    this.hide();
    this.gate.reset(this.scene.time.now);
    getAudioManager(this.scene)?.playSfx("draftOpen");
    const augments = augmentIds.map(getAugment).filter((augment): augment is AugmentDefinition => augment !== undefined);
    const width = Math.max(3, augments.length) * (CARD_WIDTH + CARD_GAP) + 60;
    const height = CARD_HEIGHT + uiSize(150);
    const { left, top } = this.kit.card(width, height, NEON.purple);
    const centerX = left + width / 2;
    this.kit.heading(centerX, top + 30, title, NEON.text.purple, "12px");
    this.kit.label(centerX, top + uiSize(54), "Choose an augment", "14px", HUD_VALUE_COLOR);

    const rowWidth = augments.length * CARD_WIDTH + (augments.length - 1) * CARD_GAP;
    augments.forEach((augment, index) => {
      const x = centerX - rowWidth / 2 + index * (CARD_WIDTH + CARD_GAP) + CARD_WIDTH / 2;
      this.renderCard(augment, x, top + uiSize(84) + CARD_HEIGHT / 2);
    });

    if (canReroll) {
      const reroll = this.kit.label(centerX - 120, top + height - uiSize(26), "Reroll (watch ad)", "11px", NEON.text.gold);
      this.bindChoice(reroll, REROLL_CHOICE, () => this.callbacks.onReroll());
    }
    const skip = this.kit.label(canReroll ? centerX + 120 : centerX, top + height - uiSize(26), "Skip", "11px", HUD_LABEL_COLOR);
    this.bindChoice(skip, SKIP_CHOICE, () => this.callbacks.onPick(null));
    this.fadeInChoices();
  }

  /** Make an object a choice that picks on a full press and release once armed. */
  private bindChoice(target: Choice, choice: string, onPick: () => void): void {
    target.setInteractive({ useHandCursor: true });
    target.on("pointerdown", () => this.gate.press(choice, this.scene.time.now));
    target.on("pointerout", () => this.gate.cancel(choice));
    target.on("pointerup", () => {
      if (this.gate.release(choice, this.scene.time.now)) onPick();
    });
    target.setAlpha(DRAFT_OVERLAY_STYLE.unarmedAlpha);
    this.choices.push(target);
  }

  /** Choices start dimmed and light up when they accept input. */
  private fadeInChoices(): void {
    this.scene.tweens.add({
      targets: this.choices,
      alpha: 1,
      delay: DRAFT_OVERLAY_STYLE.inputGraceMs - DRAFT_OVERLAY_STYLE.armFadeMs,
      duration: DRAFT_OVERLAY_STYLE.armFadeMs,
    });
  }

  private renderCard(augment: AugmentDefinition, x: number, y: number): void {
    const color = RARITY_COLORS[augment.rarity];
    const stacks = RunState.get().getAugmentStacks(augment.id);
    const frame = this.kit.panel(x, y, CARD_WIDTH, CARD_HEIGHT, color);
    // Invisible hit area over the frame; the frame dims and lights up with the choice.
    const background = this.kit.add(this.scene.add.rectangle(x, y, CARD_WIDTH, CARD_HEIGHT, 0x000000, 0));
    frame.setAlpha(DRAFT_OVERLAY_STYLE.unarmedAlpha);
    this.choices.push(frame);
    background.on("pointerover", () => drawPanel(frame, CARD_WIDTH, CARD_HEIGHT, { accent: color, corners: true, frameAlpha: 1 }));
    background.on("pointerout", () => drawPanel(frame, CARD_WIDTH, CARD_HEIGHT, { accent: color }));
    this.bindChoice(background, augment.id, () => {
      getAudioManager(this.scene)?.playSfx("menuAccept");
      this.callbacks.onPick(augment.id);
    });

    this.kit.add(this.scene.add.image(x, y - uiSize(66), augmentIconKey(augment.icon)).setScale(3));
    this.kit.label(x, y - uiSize(18), augment.name, "14px", colorToHex(color));
    this.kit.label(x, y + uiSize(2), augment.rarity.toUpperCase(), "8px", HUD_LABEL_COLOR);
    this.kit.add(
      this.scene.add
        .text(x, y + uiSize(30), augment.description, {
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
    this.scene.tweens.killTweensOf(this.choices);
    this.choices = [];
    this.kit.clear();
  }

  destroy(): void {
    this.hide();
  }
}
