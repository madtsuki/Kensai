import * as Phaser from "phaser";
import { startRun } from "./startRun";
import { getAudioManager } from "../services/AudioManager";
import { HUD_SCORE_COLOR, HUD_FONT_FAMILY } from "../config/ui";
import { EventBus } from "../EventBus";
import { markTestHookReady } from "../testing/testHook";

export class MenuScene extends Phaser.Scene {
  private starting = false;

  constructor() {
    super({ key: "MenuScene" });
  }

  create() {
    this.starting = false;
    this.cameras.main.setBackgroundColor("#0a0a0f");

    const audio = getAudioManager(this);
    audio?.playMusic("menu");

    const centerX = this.scale.width / 2;
    const centerY = this.scale.height / 2;

    // Title
    this.add
      .text(centerX, 120, "Kensai", {
        fontSize: "48px",
        color: HUD_SCORE_COLOR,
        fontFamily: HUD_FONT_FAMILY,
        fontStyle: "bold",
      })
      .setOrigin(0.5, 0.5);

    // Play button
    const playText = this.add
      .text(centerX, centerY - 40, "Play", {
        fontSize: "24px",
        color: "#39ff14",
        fontFamily: HUD_FONT_FAMILY,
      })
      .setOrigin(0.5, 0.5)
      .setInteractive({ useHandCursor: true });

    playText.on("pointerdown", () => {
      getAudioManager(this)?.playSfx("menuAccept");
      this.onPlay();
    });

    // Sign in hint (shown when not authenticated - we detect this when Play fails to create session)
    this.add
      .text(centerX, this.scale.height - 40, "Sign in to save scores", {
        fontSize: "12px",
        color: "#666",
        fontFamily: HUD_FONT_FAMILY,
      })
      .setOrigin(0.5, 0.5);

    EventBus.emit("current-scene-ready", this);
    markTestHookReady();
  }

  private onPlay(): void {
    if (this.starting) return;
    this.starting = true;
    void startRun(this);
  }
}
