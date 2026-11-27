import * as Phaser from "phaser";
import { RunState } from "../state/RunState";
import { startRun } from "./startRun";
import { getAudioManager } from "../services/AudioManager";
import {
  HUD_SCORE_COLOR,
  HUD_FONT_FAMILY,
  HUD_LABEL_COLOR,
} from "../config/ui";

export interface GameOverData {
  score?: number;
  rank?: number | null;
  victory?: boolean;
  soulsEarned?: number;
}

export class GameOverScene extends Phaser.Scene {
  private starting = false;

  constructor() {
    super({ key: "GameOverScene" });
  }

  create(data: GameOverData) {
    this.starting = false;
    this.cameras.main.setBackgroundColor("#0a0a0f");

    getAudioManager(this)?.stopMusic();
    getAudioManager(this)?.playSfx("gameOver");

    const centerX = this.scale.width / 2;
    const centerY = this.scale.height / 2;

    const score = data.score ?? RunState.get().getScore();
    const rank = data.rank ?? null;
    const gameState = RunState.get();
    const floorsCleared = gameState.getFloorsCleared();

    // Game Over title
    this.add
      .text(centerX, 120, data.victory === true ? "Victory!" : "Game Over", {
        fontSize: "36px",
        color: data.victory === true ? "#ffd23f" : "#ff4444",
        fontFamily: HUD_FONT_FAMILY,
        fontStyle: "bold",
      })
      .setOrigin(0.5, 0.5);

    // Score
    this.add
      .text(centerX, centerY - 60, `Score: ${score}`, {
        fontSize: "28px",
        color: HUD_SCORE_COLOR,
        fontFamily: HUD_FONT_FAMILY,
      })
      .setOrigin(0.5, 0.5);

    if ((data.soulsEarned ?? 0) > 0) {
      this.add
        .text(centerX, centerY + 8, `+${data.soulsEarned} souls`, { fontSize: "16px", color: "#b35cff", fontFamily: HUD_FONT_FAMILY })
        .setOrigin(0.5, 0.5);
    }

    // Floors cleared
    this.add
      .text(centerX, centerY - 30, `Floors cleared: ${floorsCleared}`, {
        fontSize: "20px",
        color: HUD_LABEL_COLOR,
        fontFamily: HUD_FONT_FAMILY,
      })
      .setOrigin(0.5, 0.5);

    // Rank (if submitted)
    if (rank !== null) {
      this.add
        .text(centerX, centerY - 5, `Rank: #${rank}`, {
          fontSize: "20px",
          color: "#ffaa00",
          fontFamily: HUD_FONT_FAMILY,
        })
        .setOrigin(0.5, 0.5);
    }

    // Retry button
    const retryText = this.add
      .text(centerX, centerY + 40, "Retry", {
        fontSize: "24px",
        color: "#39ff14",
        fontFamily: HUD_FONT_FAMILY,
      })
      .setOrigin(0.5, 0.5)
      .setInteractive({ useHandCursor: true });

    retryText.on("pointerdown", () => {
      getAudioManager(this)?.playSfx("menuAccept");
      this.onRetry();
    });

    // Back to Menu button
    const menuText = this.add
      .text(centerX, centerY + 90, "Back to Menu", {
        fontSize: "24px",
        color: "#ffaa00",
        fontFamily: HUD_FONT_FAMILY,
      })
      .setOrigin(0.5, 0.5)
      .setInteractive({ useHandCursor: true });

    menuText.on("pointerdown", () => {
      getAudioManager(this)?.playSfx("menuAccept");
      this.onMenu();
    });
  }

  private onRetry(): void {
    if (this.starting) return;
    this.starting = true;
    void startRun(this);
  }

  private onMenu() {
    this.scene.start("MenuScene");
  }
}
