import type * as Phaser from "phaser";
import { HUD_VALUE_COLOR, NEON } from "../config/ui";
import { LEADERBOARDS_ENABLED } from "../config/features";
import { OverlayKit } from "./OverlayKit";

export interface RevivePromptCallbacks {
  onAccept: () => void;
  onDecline: () => void;
}

/** "You died: watch an ad to revive?" Offered once per run when the platform has rewarded ads. */
export class RevivePrompt {
  private readonly kit: OverlayKit;

  constructor(
    scene: Phaser.Scene,
    private readonly callbacks: RevivePromptCallbacks
  ) {
    this.kit = new OverlayKit(scene, 240);
  }

  show(): void {
    this.kit.clear();
    const width = 420;
    const height = 220;
    const { left, top } = this.kit.card(width, height, NEON.red);
    const centerX = left + width / 2;
    this.kit.heading(centerX, top + 36, "You fell", NEON.text.red, "16px");
    this.kit.label(centerX, top + 74, "Watch an ad to revive with full health?", "13px", HUD_VALUE_COLOR);
    this.kit.label(centerX, top + 98, LEADERBOARDS_ENABLED ? "Once per run. Revived runs are marked on leaderboards." : "Once per run.", "10px");
    this.kit.button(centerX - 95, top + height - 50, 170, "REVIVE (AD)", true, () => {
      this.kit.clear();
      this.callbacks.onAccept();
    }, NEON.text.green);
    this.kit.button(centerX + 95, top + height - 50, 170, "GIVE UP", true, () => {
      this.kit.clear();
      this.callbacks.onDecline();
    }, NEON.text.red);
  }

  showWaiting(): void {
    this.kit.clear();
    const { left, top } = this.kit.card(320, 120, NEON.gold);
    this.kit.label(left + 160, top + 60, "Ad playing...", "14px", HUD_VALUE_COLOR);
  }

  hide(): void {
    this.kit.clear();
  }

  destroy(): void {
    this.kit.clear();
  }
}
