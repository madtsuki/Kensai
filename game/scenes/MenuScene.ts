import Phaser from "phaser";
import { GameState } from "../state/GameState";
import { ApiService } from "../services/ApiService";
import { getAudioManager } from "../services/AudioManager";
import { HUD_SCORE_COLOR, HUD_FONT_FAMILY } from "../config/ui";

export class MenuScene extends Phaser.Scene {
  private leaderboardPanel: Phaser.GameObjects.Container | null = null;

  constructor() {
    super({ key: "MenuScene" });
  }

  create() {
    this.cameras.main.setBackgroundColor("#0a0a0f");

    const audio = getAudioManager(this);
    audio?.playMusic("menu");

    const centerX = this.scale.width / 2;
    const centerY = this.scale.height / 2;

    // Title
    this.add
      .text(centerX, 120, "Rando", {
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

    // Settings placeholder (commented out for now)
    // this.add
    //   .text(centerX, centerY + 20, "Settings (coming soon)", {
    //     fontSize: "16px",
    //     color: "#666",
    //     fontFamily: HUD_FONT_FAMILY,
    //   })
    //   .setOrigin(0.5, 0.5);

    // Leaderboard button (commented out for now)
    // const leaderboardText = this.add
    //   .text(centerX, centerY + 60, "Leaderboard", {
    //     fontSize: "24px",
    //     color: "#ffaa00",
    //     fontFamily: HUD_FONT_FAMILY,
    //   })
    //   .setOrigin(0.5, 0.5)
    //   .setInteractive({ useHandCursor: true });

    // leaderboardText.on("pointerdown", () => this.onLeaderboard());

    // Sign in hint (shown when not authenticated - we detect this when Play fails to create session)
    this.add
      .text(centerX, this.scale.height - 40, "Sign in to save scores", {
        fontSize: "12px",
        color: "#666",
        fontFamily: HUD_FONT_FAMILY,
      })
      .setOrigin(0.5, 0.5);
  }

  private async onPlay() {
    const session = await ApiService.createSession();
    if (session !== null) {
      GameState.get().setSession(session.sessionId);
    }
    GameState.reset();
    this.scene.start("MainScene");
  }

  private async onLeaderboard() {
    if (this.leaderboardPanel !== null) {
      this.leaderboardPanel.destroy();
      this.leaderboardPanel = null;
      return;
    }

    const entries = await ApiService.getLeaderboard();
    const panel = this.add.container(this.scale.width / 2, 200);

    if (entries === null || entries.length === 0) {
      const noData = this.add
        .text(0, 0, entries === null ? "Sign in to view leaderboard" : "No scores yet", {
          fontSize: "16px",
          color: "#888",
          fontFamily: HUD_FONT_FAMILY,
        })
        .setOrigin(0.5, 0);
      panel.add(noData);
    } else {
      const title = this.add
        .text(0, 0, "Top Scores", {
          fontSize: "20px",
          color: HUD_SCORE_COLOR,
          fontFamily: HUD_FONT_FAMILY,
          fontStyle: "bold",
        })
        .setOrigin(0.5, 0);
      panel.add(title);

      entries.forEach((entry, i) => {
        const line = this.add
          .text(0, 30 + i * 24, `${entry.rank}. ${entry.username}: ${entry.score}`, {
            fontSize: "14px",
            color: "#ccc",
            fontFamily: HUD_FONT_FAMILY,
          })
          .setOrigin(0.5, 0);
        panel.add(line);
      });

      const closeHint = this.add
        .text(0, 30 + entries.length * 24 + 20, "Click Leaderboard again to close", {
          fontSize: "11px",
          color: "#555",
          fontFamily: HUD_FONT_FAMILY,
        })
        .setOrigin(0.5, 0);
      panel.add(closeHint);
    }

    panel.setScrollFactor(0);
    this.leaderboardPanel = panel;
  }
}
