import Phaser from "phaser";
import { EventBus } from "../EventBus";
import { GameState } from "../state/GameState";
import {
  HUD_BAR_HEIGHT,
  HUD_BAR_Y,
  HUD_BAR_COLOR,
  HUD_BAR_ALPHA,
  HUD_BAR_BORDER,
  HUD_BAR_BORDER_COLOR,
  HUD_PADDING,
  HUD_VALUE_FONT_SIZE,
  HUD_LABEL_FONT_SIZE,
  HUD_VALUE_COLOR,
  HUD_LABEL_COLOR,
  HUD_ACCENT_COLOR,
  HUD_HEALTH_COLOR,
  HUD_FONT_FAMILY,
} from "../config/ui";
import { W, PLAYER_MAX_HEALTH } from "../config/gameplay";

/** Horizontal stat block: label on top, value below. Returns [container, valueText]. */
function createStatBlock(
  scene: Phaser.Scene,
  x: number,
  y: number,
  label: string,
  value: string,
  valueColor: string = HUD_VALUE_COLOR
): { container: Phaser.GameObjects.Container; valueText: Phaser.GameObjects.Text } {
  const container = scene.add.container(x, y);

  const labelText = scene.add
    .text(0, 0, label, {
      fontSize: HUD_LABEL_FONT_SIZE,
      color: HUD_LABEL_COLOR,
      fontFamily: HUD_FONT_FAMILY,
    })
    .setOrigin(0, 0);

  const valueText = scene.add
    .text(0, 12, value, {
      fontSize: HUD_VALUE_FONT_SIZE,
      color: valueColor,
      fontFamily: HUD_FONT_FAMILY,
      fontStyle: "bold",
    })
    .setOrigin(0, 0);

  container.add([labelText, valueText]);
  return { container, valueText };
}

export class HUD {
  private scene: Phaser.Scene;
  private gameState: GameState;
  private barContainer!: Phaser.GameObjects.Container;
  private healthValue!: Phaser.GameObjects.Text;
  private roundValue!: Phaser.GameObjects.Text;
  private scoreValue!: Phaser.GameObjects.Text;
  private killsValue!: Phaser.GameObjects.Text;
  private timerValue!: Phaser.GameObjects.Text;
  private gameStateChangedHandler: () => void;

  constructor(scene: Phaser.Scene, gameState: GameState) {
    this.scene = scene;
    this.gameState = gameState;
    this.gameStateChangedHandler = () => {
      this.updateAll();
    };
  }

  create(): void {
    const barWidth = W;
    const barCenterY = HUD_BAR_Y + HUD_BAR_HEIGHT / 2;

    this.barContainer = this.scene.add.container(0, 0);

    const bg = this.scene.add
      .rectangle(
        barWidth / 2,
        barCenterY,
        barWidth,
        HUD_BAR_HEIGHT,
        HUD_BAR_COLOR,
        HUD_BAR_ALPHA
      )
      .setStrokeStyle(HUD_BAR_BORDER, HUD_BAR_BORDER_COLOR);
    this.barContainer.add(bg);

    const hpBlock = createStatBlock(
      this.scene,
      HUD_PADDING,
      HUD_BAR_HEIGHT / 2 - 18,
      "HP",
      this.formatHealth(),
      HUD_HEALTH_COLOR
    );
    this.healthValue = hpBlock.valueText;
    this.barContainer.add(hpBlock.container);

    const roundBlock = createStatBlock(
      this.scene,
      HUD_PADDING + 100,
      HUD_BAR_HEIGHT / 2 - 18,
      "ROUND",
      String(this.gameState.getRound()),
      HUD_ACCENT_COLOR
    );
    this.roundValue = roundBlock.valueText;
    this.barContainer.add(roundBlock.container);

    const scoreBlock = createStatBlock(
      this.scene,
      W / 2 - 60,
      HUD_BAR_HEIGHT / 2 - 18,
      "SCORE",
      String(this.gameState.getScore()),
      HUD_ACCENT_COLOR
    );
    this.scoreValue = scoreBlock.valueText;
    this.barContainer.add(scoreBlock.container);

    const killsBlock = createStatBlock(
      this.scene,
      W - HUD_PADDING - 180,
      HUD_BAR_HEIGHT / 2 - 18,
      "KILLS",
      this.formatKills()
    );
    this.killsValue = killsBlock.valueText;
    this.barContainer.add(killsBlock.container);

    const timerBlock = createStatBlock(
      this.scene,
      W - HUD_PADDING - 100,
      HUD_BAR_HEIGHT / 2 - 18,
      "TIME",
      this.formatTimer()
    );
    this.timerValue = timerBlock.valueText;
    this.barContainer.add(timerBlock.container);

    this.barContainer.setScrollFactor(0);
    this.scene.add.existing(this.barContainer);

    EventBus.on("game-state-changed", this.gameStateChangedHandler);
  }

  private formatHealth(): string {
    const h = this.gameState.getHealth();
    return "♥".repeat(h) + "♡".repeat(PLAYER_MAX_HEALTH - h);
  }

  private formatKills(): string {
    const total = this.gameState.getStats().kills;
    const round = this.gameState.getRoundKills();
    return `${total} · ${round} this round`;
  }

  private formatTimer(): string {
    const ms = this.gameState.getElapsedMs();
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds.toString().padStart(2, "0")}`;
  }

  private updateAll(): void {
    this.healthValue.setText(this.formatHealth());
    this.roundValue.setText(String(this.gameState.getRound()));
    this.scoreValue.setText(String(this.gameState.getScore()));
    this.killsValue.setText(this.formatKills());
    this.timerValue.setText(this.formatTimer());
  }

  update(): void {
    this.timerValue.setText(this.formatTimer());
  }

  destroy(): void {
    EventBus.removeListener("game-state-changed", this.gameStateChangedHandler);
    this.barContainer.destroy();
  }
}
