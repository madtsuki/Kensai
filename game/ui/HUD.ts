import Phaser from "phaser";
import { EventBus } from "../EventBus";
import { GameState } from "../state/GameState";
import {
  HUD_ACCENT_COLOR,
  HUD_LABEL_COLOR,
  HUD_VALUE_COLOR,
  HUD_HEALTH_COLOR,
  HUD_FONT_FAMILY,
} from "../config/ui";
import { W } from "../config/gameplay";

/** Max health pips to render (base 3 + talent extra 3). */
const MAX_HEALTH_PIPS = 6;

const BAR_H = 52;
const BAR_Y = 0;
const PAD = 20;

export class HUD {
  private scene: Phaser.Scene;
  private gameState: GameState;
  private root!: Phaser.GameObjects.Container;

  // Live text refs
  private healthPips: Phaser.GameObjects.Rectangle[] = [];
  private roundText!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;
  private killsText!: Phaser.GameObjects.Text;
  private timerText!: Phaser.GameObjects.Text;

  private gameStateChangedHandler: () => void;

  constructor(scene: Phaser.Scene, gameState: GameState) {
    this.scene = scene;
    this.gameState = gameState;
    this.gameStateChangedHandler = () => this.updateAll();
  }

  create(): void {
    this.root = this.scene.add.container(0, 0);
    this.root.setScrollFactor(0);
    this.root.setDepth(100);

    // Background bar
    const bg = this.scene.add
      .rectangle(W / 2, BAR_Y + BAR_H / 2, W, BAR_H, 0x080810, 0.94)
      .setStrokeStyle(1, 0x1c1c30);
    this.root.add(bg);

    // Bottom border accent
    const borderLine = this.scene.add
      .rectangle(W / 2, BAR_Y + BAR_H, W, 1, 0x00d4aa, 0.25);
    this.root.add(borderLine);

    this.buildLeft();
    this.buildCenter();
    this.buildRight();

    this.scene.add.existing(this.root);
    EventBus.on("game-state-changed", this.gameStateChangedHandler);
  }

  // ── Left: HP bar ────────────────────────────────────────────────────────────

  private buildLeft(): void {
    const midY = BAR_Y + BAR_H / 2;
    const x = PAD;

    // "HP" label
    this.scene.add
      .text(x, midY - 13, "HP", {
        fontSize: "9px",
        color: HUD_LABEL_COLOR,
        fontFamily: HUD_FONT_FAMILY,
        letterSpacing: 2,
      })
      .setOrigin(0, 0.5);

    const pipW = 18;
    const pipH = 10;
    const pipGap = 5;
    const pipStartX = x + 26;

    for (let i = 0; i < MAX_HEALTH_PIPS; i++) {
      const pip = this.scene.add.rectangle(
        pipStartX + i * (pipW + pipGap) + pipW / 2,
        midY - 2,
        pipW,
        pipH,
        0xff4466,
        1
      );
      this.healthPips.push(pip);
      this.root.add(pip);
    }

    // Static label added after pips are positioned
    this.root.add(
      this.scene.add
        .text(x, midY - 13, "HP", {
          fontSize: "9px",
          color: HUD_LABEL_COLOR,
          fontFamily: HUD_FONT_FAMILY,
          letterSpacing: 2,
        })
        .setOrigin(0, 0.5)
    );
  }

  // ── Center: Round ───────────────────────────────────────────────────────────

  private buildCenter(): void {
    const midY = BAR_Y + BAR_H / 2;
    const cx = W / 2;

    // Round badge background
    const badgeW = 110;
    const badgeH = 32;
    this.root.add(
      this.scene.add
        .rectangle(cx, midY, badgeW, badgeH, 0x00d4aa, 0.12)
        .setStrokeStyle(1, 0x00d4aa)
    );

    this.roundText = this.scene.add
      .text(cx, midY, `ROUND ${this.gameState.getRound()}`, {
        fontSize: "13px",
        color: HUD_ACCENT_COLOR,
        fontFamily: HUD_FONT_FAMILY,
        fontStyle: "bold",
        letterSpacing: 2,
      })
      .setOrigin(0.5, 0.5);
    this.root.add(this.roundText);
  }

  // ── Right: Score · Kills · Timer ────────────────────────────────────────────

  private buildRight(): void {
    const midY = BAR_Y + BAR_H / 2;

    // Three stat columns from the right edge
    const slots: { label: string; x: number }[] = [
      { label: "TIME",  x: W - PAD - 0 },
      { label: "KILLS", x: W - PAD - 110 },
      { label: "SCORE", x: W - PAD - 220 },
    ];

    // Separator before right cluster
    this.root.add(
      this.scene.add
        .rectangle(W - PAD - 265, midY, 1, BAR_H - 18, 0x2a2a44, 1)
    );

    slots.forEach(({ label, x }) => {
      this.root.add(
        this.scene.add
          .text(x, midY - 12, label, {
            fontSize: "9px",
            color: HUD_LABEL_COLOR,
            fontFamily: HUD_FONT_FAMILY,
            letterSpacing: 2,
          })
          .setOrigin(1, 0.5)
      );

      const valueText = this.scene.add
        .text(x, midY + 8, "0", {
          fontSize: "18px",
          color: label === "SCORE" ? HUD_ACCENT_COLOR : HUD_VALUE_COLOR,
          fontFamily: HUD_FONT_FAMILY,
          fontStyle: "bold",
        })
        .setOrigin(1, 0.5);
      this.root.add(valueText);

      if (label === "SCORE") this.scoreText = valueText;
      else if (label === "KILLS") this.killsText = valueText;
      else if (label === "TIME") this.timerText = valueText;
    });

    // Vertical separators between stat columns
    [W - PAD - 55, W - PAD - 165].forEach((sx) => {
      this.root.add(
        this.scene.add.rectangle(sx, midY, 1, BAR_H - 18, 0x2a2a44, 1)
      );
    });

    // Initialise values
    this.updateAll();
  }

  // ── Updates ─────────────────────────────────────────────────────────────────

  private updateAll(): void {
    if (!this.root?.active) return;
    this.updateHealth();
    this.roundText?.setText(`ROUND ${this.gameState.getRound()}`);
    this.scoreText?.setText(String(this.gameState.getScore()));
    this.killsText?.setText(String(this.gameState.getStats().kills));
    this.timerText?.setText(this.formatTimer());
  }

  private updateHealth(): void {
    const hp = this.gameState.getHealth();
    const maxHp = this.gameState.getMaxHealth();
    this.healthPips.forEach((pip, i) => {
      pip.setVisible(i < maxHp);
      if (i < maxHp) {
        if (i < hp) {
          pip.setFillStyle(0xff4466, 1);
        } else {
          pip.setFillStyle(0x2a1a1f, 1);
          pip.setStrokeStyle(1, 0x4a2030);
        }
      }
    });
  }

  private formatTimer(): string {
    const ms = this.gameState.getElapsedMs();
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds.toString().padStart(2, "0")}`;
  }

  update(): void {
    this.timerText?.setText(this.formatTimer());
    this.updateHealth();
  }

  destroy(): void {
    EventBus.removeListener("game-state-changed", this.gameStateChangedHandler);
    this.root.destroy();
  }
}
