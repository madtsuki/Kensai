import Phaser from "phaser";
import { GameState } from "../state/GameState";
import {
  HUD_ACCENT_COLOR,
  HUD_FONT_FAMILY,
  HUD_LABEL_COLOR,
  HUD_VALUE_COLOR,
} from "../config/ui";
import { W } from "../config/gameplay";

export interface RoundCompleteOverlayCallbacks {
  onContinue: () => void;
}

export class RoundCompleteOverlay {
  private scene: Phaser.Scene;
  private container: Phaser.GameObjects.Container;
  private callbacks: RoundCompleteOverlayCallbacks;

  constructor(
    scene: Phaser.Scene,
    callbacks: RoundCompleteOverlayCallbacks
  ) {
    this.scene = scene;
    this.callbacks = callbacks;
    this.container = scene.add.container(0, 0);
    this.container.setVisible(false);
  }

  show(): void {
    const gameState = GameState.get();
    const centerX = this.scene.scale.width / 2;
    const centerY = this.scene.scale.height / 2;

    this.container.removeAll(true);

    const durationMs = gameState.getRoundDurationMs();
    const minutes = Math.floor(durationMs / 60000);
    const seconds = Math.floor((durationMs % 60000) / 1000);
    const timeStr = `${minutes}:${seconds.toString().padStart(2, "0")}`;

    const round = gameState.getRound();
    const kills = gameState.getRoundKills();
    const score = gameState.getScore();

    const overlayWidth = 420;
    const overlayHeight = 340;

    const darkBg = this.scene.add
      .rectangle(centerX, centerY, W + 100, 900, 0x000000, 0.85)
      .setInteractive({ useHandCursor: false });
    this.container.add(darkBg);

    const cardBg = this.scene.add
      .rectangle(centerX, centerY, overlayWidth, overlayHeight, 0x0d0d14, 1)
      .setStrokeStyle(2, 0x1a1a2e);
    this.container.add(cardBg);

    const accentLine = this.scene.add
      .rectangle(
        centerX,
        centerY - overlayHeight / 2 + 4,
        overlayWidth - 24,
        2,
        0x00d4aa,
        1
      );
    this.container.add(accentLine);

    const titleText = this.scene.add
      .text(centerX, centerY - 110, `Round ${round} Complete`, {
        fontSize: "26px",
        color: HUD_ACCENT_COLOR,
        fontFamily: HUD_FONT_FAMILY,
        fontStyle: "bold",
      })
      .setOrigin(0.5, 0.5);
    this.container.add(titleText);

    const statY = centerY - 45;

    this.container.add(
      this.scene.add
        .text(centerX - 80, statY, "Kills", {
          fontSize: "12px",
          color: HUD_LABEL_COLOR,
          fontFamily: HUD_FONT_FAMILY,
        })
        .setOrigin(0.5, 0.5)
    );
    this.container.add(
      this.scene.add
        .text(centerX - 80, statY + 20, String(kills), {
          fontSize: "22px",
          color: HUD_VALUE_COLOR,
          fontFamily: HUD_FONT_FAMILY,
          fontStyle: "bold",
        })
        .setOrigin(0.5, 0.5)
    );

    this.container.add(
      this.scene.add
        .text(centerX, statY, "Time", {
          fontSize: "12px",
          color: HUD_LABEL_COLOR,
          fontFamily: HUD_FONT_FAMILY,
        })
        .setOrigin(0.5, 0.5)
    );
    this.container.add(
      this.scene.add
        .text(centerX, statY + 20, timeStr, {
          fontSize: "22px",
          color: HUD_VALUE_COLOR,
          fontFamily: HUD_FONT_FAMILY,
          fontStyle: "bold",
        })
        .setOrigin(0.5, 0.5)
    );

    this.container.add(
      this.scene.add
        .text(centerX + 80, statY, "Score", {
          fontSize: "12px",
          color: HUD_LABEL_COLOR,
          fontFamily: HUD_FONT_FAMILY,
        })
        .setOrigin(0.5, 0.5)
    );
    this.container.add(
      this.scene.add
        .text(centerX + 80, statY + 20, String(score), {
          fontSize: "22px",
          color: HUD_ACCENT_COLOR,
          fontFamily: HUD_FONT_FAMILY,
          fontStyle: "bold",
        })
        .setOrigin(0.5, 0.5)
    );

    const btnWidth = 180;
    const btnHeight = 44;
    const btnY = centerY + 75;

    const btnBg = this.scene.add
      .rectangle(centerX, btnY, btnWidth, btnHeight, 0x00d4aa, 0.2)
      .setStrokeStyle(2, 0x00d4aa)
      .setInteractive({ useHandCursor: true });
    btnBg.on("pointerdown", () => this.callbacks.onContinue());
    btnBg.on("pointerover", () => btnBg.setFillStyle(0x00d4aa, 0.3));
    btnBg.on("pointerout", () => btnBg.setFillStyle(0x00d4aa, 0.2));
    this.container.add(btnBg);

    const continueText = this.scene.add
      .text(centerX, btnY, "Continue", {
        fontSize: "18px",
        color: HUD_ACCENT_COLOR,
        fontFamily: HUD_FONT_FAMILY,
        fontStyle: "bold",
      })
      .setOrigin(0.5, 0.5)
      .setInteractive({ useHandCursor: true });
    continueText.on("pointerdown", () => this.callbacks.onContinue());
    this.container.add(continueText);

    this.container.setVisible(true);
  }

  hide(): void {
    this.container.setVisible(false);
    this.container.removeAll(true);
  }

  destroy(): void {
    this.container.destroy();
  }
}
