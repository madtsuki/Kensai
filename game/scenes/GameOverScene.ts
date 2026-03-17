import Phaser from "phaser";
import { GameState } from "../state/GameState";
import { ApiService } from "../services/ApiService";
import { getAudioManager } from "../services/AudioManager";
import {
  HUD_SCORE_COLOR,
  HUD_FONT_FAMILY,
  HUD_LABEL_COLOR,
} from "../config/ui";

interface GameOverData {
  score?: number;
  rank?: number | null;
}

export class GameOverScene extends Phaser.Scene {
  constructor() {
    super({ key: "GameOverScene" });
  }

  create(data: GameOverData) {
    this.cameras.main.setBackgroundColor("#0a0a0f");

    getAudioManager(this)?.stopMusic();
    getAudioManager(this)?.playSfx("gameOver");

    const centerX = this.scale.width / 2;
    const centerY = this.scale.height / 2;

    const score = data.score ?? GameState.get().getScore();
    const rank = data.rank ?? null;
    const gameState = GameState.get();
    const roundsCompleted = gameState.getRound() - 1;

    // Game Over title
    this.add
      .text(centerX, 120, "Game Over", {
        fontSize: "36px",
        color: "#ff4444",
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

    // Rounds completed
    this.add
      .text(centerX, centerY - 30, `Rounds: ${roundsCompleted}`, {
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

  private async onRetry() {
    const session = await ApiService.createSession();
    if (session !== null) {
      GameState.get().setSession(session.sessionId);
    }
    GameState.reset();
    this.scene.start("MainScene");
  }

  private onMenu() {
    this.scene.start("MenuScene");
  }
}
