import Phaser from "phaser";
import { EventBus } from "../EventBus";
import { GameState } from "../state/GameState";
import {
  HUD_SCORE_X,
  HUD_SCORE_Y,
  HUD_LABEL_Y,
  HUD_SCORE_FONT_SIZE,
  HUD_LABEL_FONT_SIZE,
  HUD_SCORE_COLOR,
  HUD_LABEL_COLOR,
  HUD_FONT_FAMILY,
} from "../config/ui";

export class HUD {
  private scene: Phaser.Scene;
  private gameState: GameState;
  private scoreText!: Phaser.GameObjects.Text;
  private gameStateChangedHandler: () => void;

  constructor(scene: Phaser.Scene, gameState: GameState) {
    this.scene = scene;
    this.gameState = gameState;
    this.gameStateChangedHandler = () => this.updateScore();
  }

  create(): void {
    this.scoreText = this.scene.add
      .text(HUD_SCORE_X, HUD_SCORE_Y, String(this.gameState.getScore()), {
        fontSize: HUD_SCORE_FONT_SIZE,
        color: HUD_SCORE_COLOR,
        fontFamily: HUD_FONT_FAMILY,
        fontStyle: "bold",
      })
      .setOrigin(0.5, 0)
      .setScrollFactor(0);

    this.scene.add
      .text(HUD_SCORE_X, HUD_LABEL_Y, "SCORE", {
        fontSize: HUD_LABEL_FONT_SIZE,
        color: HUD_LABEL_COLOR,
        fontFamily: HUD_FONT_FAMILY,
      })
      .setOrigin(0.5, 0)
      .setScrollFactor(0);

    EventBus.on("game-state-changed", this.gameStateChangedHandler);
  }

  update(): void {
    // Called from scene update if needed; score updates via EventBus
  }

  destroy(): void {
    EventBus.removeListener("game-state-changed", this.gameStateChangedHandler);
    this.scoreText.destroy();
  }

  private updateScore(): void {
    this.scoreText.setText(String(this.gameState.getScore()));
  }
}
