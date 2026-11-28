import * as Phaser from "phaser";
import { EventBus } from "../EventBus";
import { RunState } from "../state/RunState";
import {
  HUD_ACCENT_COLOR,
  HUD_LABEL_COLOR,
  HUD_VALUE_COLOR,
  HUD_FONT_FAMILY,
} from "../config/ui";

/** Max health pips to render (talents and augments can add up to ~10). */
const MAX_HEALTH_PIPS = 12;

const BAR_H = 52;
const BAR_Y = 0;
const PAD = 20;

export interface HUDCreateOptions {
  /** Viewport width for positioning (e.g. scale.width). */
  width: number;
}

export class HUD {
  private scene: Phaser.Scene;
  private gameState: RunState;
  private root!: Phaser.GameObjects.Container;
  private width: number;

  // Live text refs
  private healthPips: Phaser.GameObjects.Rectangle[] = [];
  private roundText!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;
  private killsText!: Phaser.GameObjects.Text;
  private timerText!: Phaser.GameObjects.Text;
  private goldText!: Phaser.GameObjects.Text;
  private levelText!: Phaser.GameObjects.Text;
  private shieldText!: Phaser.GameObjects.Text;
  private xpBar!: Phaser.GameObjects.Rectangle;

  private gameStateChangedHandler: () => void;

  constructor(scene: Phaser.Scene, gameState: RunState) {
    this.scene = scene;
    this.gameState = gameState;
    this.width = 1280; // default, overridden in create
    this.gameStateChangedHandler = () => this.updateAll();
  }

  create(options: HUDCreateOptions): void {
    this.width = options.width;
    this.healthPips = [];

    this.root = this.scene.add.container(0, 0);
    this.root.setDepth(100);

    const cx = this.width / 2;
    const midY = BAR_Y + BAR_H / 2;

    // Background bar
    const bg = this.scene.add
      .rectangle(cx, midY, this.width, BAR_H, 0x080810, 0.94)
      .setStrokeStyle(1, 0x1c1c30);
    this.root.add(bg);

    // Bottom border accent
    const borderLine = this.scene.add
      .rectangle(cx, BAR_Y + BAR_H, this.width, 1, 0x00d4aa, 0.25);
    this.root.add(borderLine);

    this.buildLeft(midY);
    this.buildProgress(midY);
    this.buildCenter(cx, midY);
    this.buildRight(midY);

    this.scene.add.existing(this.root);
    EventBus.on("game-state-changed", this.gameStateChangedHandler);
  }

  /** Rebuild HUD layout for new viewport dimensions. Call on scale resize. */
  rebuild(options: HUDCreateOptions): void {
    this.destroy();
    this.create(options);
  }

  private buildLeft(midY: number): void {
    const x = PAD;

    const pipW = 12;
    const pipH = 10;
    const pipGap = 4;
    const pipStartX = x + 26;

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
  }

  private buildCenter(cx: number, midY: number): void {
    const badgeW = 110;
    const badgeH = 32;
    this.root.add(
      this.scene.add
        .rectangle(cx, midY, badgeW, badgeH, 0x00d4aa, 0.12)
        .setStrokeStyle(1, 0x00d4aa)
    );

    this.roundText = this.scene.add
      .text(cx, midY, `FLOOR ${this.gameState.getFloor()}`, {
        fontSize: "13px",
        color: HUD_ACCENT_COLOR,
        fontFamily: HUD_FONT_FAMILY,
        fontStyle: "bold",
        letterSpacing: 2,
      })
      .setOrigin(0.5, 0.5);
    this.root.add(this.roundText);
  }

  private buildRight(midY: number): void {
    const slots: { label: string; x: number }[] = [
      { label: "TIME", x: this.width - PAD - 0 },
      { label: "KILLS", x: this.width - PAD - 110 },
      { label: "SCORE", x: this.width - PAD - 220 },
      { label: "GOLD", x: this.width - PAD - 330 },
    ];

    this.root.add(
      this.scene.add
        .rectangle(this.width - PAD - 375, midY, 1, BAR_H - 18, 0x2a2a44, 1)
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
      else if (label === "GOLD") this.goldText = valueText.setColor("#ffd23f");
    });

    [this.width - PAD - 55, this.width - PAD - 165, this.width - PAD - 275].forEach((sx) => {
      this.root.add(
        this.scene.add.rectangle(sx, midY, 1, BAR_H - 18, 0x2a2a44, 1)
      );
    });

    this.updateAll();
  }

  /** Level, XP bar and shield, under the health pips. */
  private buildProgress(midY: number): void {
    this.levelText = this.scene.add
      .text(PAD, midY + 14, "LV 1", { fontSize: "10px", color: HUD_ACCENT_COLOR, fontFamily: HUD_FONT_FAMILY, fontStyle: "bold" })
      .setOrigin(0, 0.5);
    this.root.add(this.levelText);
    const barX = PAD + 44;
    const barWidth = 150;
    this.root.add(this.scene.add.rectangle(barX, midY + 14, barWidth, 4, 0x1c1c30, 1).setOrigin(0, 0.5));
    this.xpBar = this.scene.add.rectangle(barX, midY + 14, 0, 4, 0x00d4aa, 1).setOrigin(0, 0.5);
    this.root.add(this.xpBar);
    this.shieldText = this.scene.add
      .text(barX + barWidth + 10, midY + 14, "", { fontSize: "10px", color: "#8ad4ff", fontFamily: HUD_FONT_FAMILY })
      .setOrigin(0, 0.5);
    this.root.add(this.shieldText);
  }

  private updateProgress(): void {
    const state = this.gameState;
    const points = state.getTalentPoints();
    this.levelText?.setText(`LV ${state.getLevel()}${points > 0 ? `  +${points} [T]` : ""}`);
    const maxWidth = 150;
    this.xpBar?.setSize(Math.max(0, Math.min(1, state.getXp() / state.getXpToNextLevel())) * maxWidth, 4);
    const shield = state.getShield();
    this.shieldText?.setText(shield > 0 ? `SHIELD x${shield}` : "");
    this.goldText?.setText(String(state.getGold()));
  }

  private updateAll(): void {
    if (!this.root?.active) return;
    this.updateHealth();
    this.updateProgress();
    this.roundText?.setText(`FLOOR ${this.gameState.getFloor()}`);
    this.scoreText?.setText(String(this.gameState.getScore()));
    this.killsText?.setText(String(this.gameState.getCounters().kills));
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
    if (this.root?.active) {
      this.root.destroy();
    }
  }
}
