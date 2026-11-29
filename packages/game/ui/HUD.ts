import * as Phaser from "phaser";
import { EventBus } from "../EventBus";
import { RunState } from "../state/RunState";
import { MetaState } from "../state/MetaState";
import { heroFacesetKey } from "../content/heroes";
import { HUD_FONT_FAMILY, HUD_STYLE } from "../config/ui";

/** Max health pips to render (talents and augments can add up to ~10). */
const MAX_HEALTH_PIPS = 12;

const STYLE = HUD_STYLE;
const BAR_Y = 0;

export interface HUDCreateOptions {
  /** Viewport width for positioning (e.g. scale.width). */
  width: number;
}

type StatKey = "gold" | "score" | "kills" | "time";

export class HUD {
  private scene: Phaser.Scene;
  private gameState: RunState;
  private root!: Phaser.GameObjects.Container;
  private width: number;

  // Live text refs
  private healthPips: Phaser.GameObjects.Polygon[] = [];
  private roundText!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;
  private killsText!: Phaser.GameObjects.Text;
  private timerText!: Phaser.GameObjects.Text;
  private goldText!: Phaser.GameObjects.Text;
  private levelText!: Phaser.GameObjects.Text;
  private shieldText!: Phaser.GameObjects.Text;
  private xpBar!: Phaser.GameObjects.Rectangle;
  /** Last shown values: a change pops the number. */
  private shownValues = new Map<StatKey, string>();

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
    this.shownValues = new Map();

    this.root = this.scene.add.container(0, 0);
    this.root.setDepth(100);

    const midY = BAR_Y + STYLE.barHeight / 2;

    this.buildBackground();
    this.buildLeft(midY);
    this.buildProgress(midY);
    this.buildCenter(this.width / 2, midY);
    this.buildRight(midY);

    this.scene.add.existing(this.root);
    EventBus.on("game-state-changed", this.gameStateChangedHandler);
  }

  /** Rebuild HUD layout for new viewport dimensions. Call on scale resize. */
  rebuild(options: HUDCreateOptions): void {
    this.destroy();
    this.create(options);
  }

  /** Gradient bar with a neon edge and a soft shadow falling onto the play area. */
  private buildBackground(): void {
    const height = STYLE.barHeight;
    const background = this.scene.add.graphics();
    background
      .fillGradientStyle(STYLE.backgroundTop, STYLE.backgroundTop, STYLE.backgroundBottom, STYLE.backgroundBottom, STYLE.backgroundAlpha)
      .fillRect(0, BAR_Y, this.width, height);
    background.fillGradientStyle(0x000000, 0x000000, 0x000000, 0x000000, 0.45, 0.45, 0, 0).fillRect(0, BAR_Y + height, this.width, 14);
    background.fillStyle(STYLE.edgeGlowColor, 0.18).fillRect(0, BAR_Y + height - 2, this.width, 6);
    background.fillStyle(STYLE.edgeColor, 0.9).fillRect(0, BAR_Y + height - 1, this.width, 2);
    this.root.add(background);
  }

  private label(x: number, y: number, text: string, originX: number): Phaser.GameObjects.Text {
    const label = this.scene.add
      .text(x, y, text, { fontSize: STYLE.labelFontSize, color: STYLE.labelColor, fontFamily: HUD_FONT_FAMILY, fontStyle: "bold" })
      .setOrigin(originX, 0.5)
      .setLetterSpacing(3);
    this.root.add(label);
    return label;
  }

  private glowText(x: number, y: number, text: string, size: string, color: string, originX: number): Phaser.GameObjects.Text {
    const value = this.scene.add
      .text(x, y, text, { fontSize: size, color, fontFamily: HUD_FONT_FAMILY, fontStyle: "bold" })
      .setOrigin(originX, 0.5)
      .setShadow(0, 0, color, 8, true, true);
    this.root.add(value);
    return value;
  }

  /** Hero portrait in a glowing frame, then the health pips. */
  private buildLeft(midY: number): void {
    const size = STYLE.portrait.size;
    const portraitX = STYLE.padding + size / 2;
    const frame = this.scene.add.graphics();
    frame.fillStyle(STYLE.portrait.frameColor, 0.12).fillRect(portraitX - size / 2 - 3, midY - size / 2 - 3, size + 6, size + 6);
    frame.lineStyle(1, STYLE.portrait.frameColor, 0.9).strokeRect(portraitX - size / 2, midY - size / 2, size, size);
    this.root.add(frame);
    const facesetKey = this.facesetKey();
    if (facesetKey !== null) {
      const portrait = this.scene.add.image(portraitX, midY, facesetKey);
      portrait.setScale((size - 4) / Math.max(portrait.width, portrait.height));
      this.root.add(portrait);
    }

    const { pipWidth, pipHeight, pipGap, slant } = STYLE.health;
    // Measured from the label, so the pips clear it at any text size (phones enlarge text).
    const hpLabel = this.label(STYLE.padding + size + 10, midY - 8, "HP", 0);
    const pipStartX = hpLabel.x + hpLabel.width + 6;
    for (let index = 0; index < MAX_HEALTH_PIPS; index++) {
      const points = [slant, 0, pipWidth + slant, 0, pipWidth, pipHeight, 0, pipHeight];
      const pip = this.scene.add
        .polygon(pipStartX + index * (pipWidth + pipGap), midY - 8, points, STYLE.health.fullColor, 1)
        .setOrigin(0, 0.5);
      this.healthPips.push(pip);
      this.root.add(pip);
    }
  }

  /** The skin's faceset when it was loaded, else the hero's own. */
  private facesetKey(): string | null {
    const heroId = this.gameState.hero.id;
    const skinKey = heroFacesetKey(MetaState.get().getSkin(heroId));
    if (this.scene.textures.exists(skinKey)) return skinKey;
    const heroKey = heroFacesetKey(heroId);
    return this.scene.textures.exists(heroKey) ? heroKey : null;
  }

  /** Floor badge with corner ticks, like the selected main menu row. */
  private buildCenter(centerX: number, midY: number): void {
    const { width, height, fill } = STYLE.floor;
    const left = centerX - width / 2;
    const top = midY - height / 2;
    const badge = this.scene.add.graphics();
    badge.fillStyle(fill, 0.1).fillRect(left, top, width, height);
    badge.lineStyle(1, fill, 0.35).strokeRect(left, top, width, height);
    badge.lineStyle(2, fill, 1);
    const tick = 7;
    for (const [cornerX, cornerY, directionX, directionY] of [
      [left, top, 1, 1],
      [left + width, top, -1, 1],
      [left, top + height, 1, -1],
      [left + width, top + height, -1, -1],
    ] as const) {
      badge.lineBetween(cornerX, cornerY, cornerX + tick * directionX, cornerY);
      badge.lineBetween(cornerX, cornerY, cornerX, cornerY + tick * directionY);
    }
    this.root.add(badge);

    this.roundText = this.glowText(centerX, midY, `FLOOR ${this.gameState.getFloor()}`, "14px", STYLE.floor.color, 0.5).setLetterSpacing(3);
  }

  private buildRight(midY: number): void {
    const { slotWidth } = STYLE.stats;
    const right = this.width - STYLE.padding;
    const slots: { key: StatKey; label: string; color: string }[] = [
      { key: "time", label: "TIME", color: STYLE.stats.timeColor },
      { key: "kills", label: "KILLS", color: STYLE.stats.killsColor },
      { key: "score", label: "SCORE", color: STYLE.stats.scoreColor },
      { key: "gold", label: "GOLD", color: STYLE.stats.goldColor },
    ];

    const dividers = this.scene.add.graphics();
    dividers.lineStyle(1, STYLE.stats.dividerColor, 1);
    slots.forEach(({ key, label, color }, index) => {
      const x = right - index * slotWidth;
      const labelText = this.label(x, midY - 11, label, 1);
      const valueText = this.glowText(x, midY + 8, "0", STYLE.valueFontSize, color, 1);
      // Enlarged text (phones) would overlap: push the label and value apart by their heights.
      const overlap = labelText.y + labelText.height / 2 - (valueText.y - valueText.height / 2);
      if (overlap > 0) {
        labelText.setY(labelText.y - overlap / 2);
        valueText.setY(valueText.y + overlap / 2);
      }
      switch (key) {
        case "time":
          this.timerText = valueText;
          break;
        case "kills":
          this.killsText = valueText;
          break;
        case "score":
          this.scoreText = valueText;
          break;
        case "gold":
          this.goldText = valueText;
          break;
        default: {
          const exhaustiveCheck: never = key;
          throw new Error(`Unhandled stat: ${String(exhaustiveCheck)}`);
        }
      }
      // Slanted divider left of each slot, echoing the menu's sword slash.
      const dividerX = x - slotWidth + 26;
      dividers.lineBetween(dividerX + 5, midY - 15, dividerX - 5, midY + 15);
    });
    this.root.add(dividers);

    this.updateAll();
  }

  /** Level, XP bar and shield, under the health pips. */
  private buildProgress(midY: number): void {
    const left = STYLE.padding + STYLE.portrait.size + 10;
    const y = midY + 10;
    this.levelText = this.glowText(left, y, "LV 99", "10px", STYLE.floor.color, 0);
    // Room for a two-digit level at any text size, then the bar.
    const barX = left + this.levelText.width + 6;
    this.levelText.setText("LV 1");
    const { width, height, trackColor, fillColor } = STYLE.xp;
    this.root.add(this.scene.add.rectangle(barX, y, width, height, trackColor, 1).setOrigin(0, 0.5));
    this.xpBar = this.scene.add.rectangle(barX, y, 0, height, fillColor, 1).setOrigin(0, 0.5);
    this.root.add(this.xpBar);
    this.shieldText = this.scene.add
      .text(barX + width + 10, y, "", { fontSize: "10px", color: STYLE.shieldColor, fontFamily: HUD_FONT_FAMILY, fontStyle: "bold" })
      .setOrigin(0, 0.5);
    this.root.add(this.shieldText);
  }

  private updateProgress(): void {
    const state = this.gameState;
    const points = state.getTalentPoints();
    this.levelText?.setText(`LV ${state.getLevel()}`);
    const { width, height } = STYLE.xp;
    this.xpBar?.setSize(Math.max(0, Math.min(1, state.getXp() / state.getXpToNextLevel())) * width, height);
    // Talent points and shield sit right of the XP bar, so a long level line never covers it.
    const shield = state.getShield();
    const extras = [points > 0 ? `+${points} [T]` : "", shield > 0 ? `SHIELD x${shield}` : ""].filter((part) => part !== "");
    this.shieldText?.setText(extras.join("   "));
    this.setStat("gold", this.goldText, String(state.getGold()));
  }

  /** Set a stat's text; a new value pops briefly. */
  private setStat(key: StatKey, text: Phaser.GameObjects.Text | undefined, value: string): void {
    if (text === undefined) return;
    const previous = this.shownValues.get(key);
    if (previous === value) return;
    this.shownValues.set(key, value);
    text.setText(value);
    if (previous === undefined || key === "time") return;
    this.scene.tweens.killTweensOf(text);
    text.setScale(1);
    this.scene.tweens.add({ targets: text, scale: 1.25, duration: 70, yoyo: true, ease: "Quad.easeOut" });
  }

  private updateAll(): void {
    if (!this.root?.active) return;
    this.updateHealth();
    this.updateProgress();
    this.roundText?.setText(`FLOOR ${this.gameState.getFloor()}`);
    this.setStat("score", this.scoreText, String(this.gameState.getScore()));
    this.setStat("kills", this.killsText, String(this.gameState.getCounters().kills));
    this.setStat("time", this.timerText, this.formatTimer());
  }

  private updateHealth(): void {
    const health = this.gameState.getHealth();
    const maxHealth = this.gameState.getMaxHealth();
    this.healthPips.forEach((pip, index) => {
      pip.setVisible(index < maxHealth);
      if (index >= maxHealth) return;
      if (index < health) {
        pip.setFillStyle(STYLE.health.fullColor, 1);
        pip.setStrokeStyle(1, STYLE.health.flashStroke, 0.9);
      } else {
        pip.setFillStyle(STYLE.health.emptyColor, 1);
        pip.setStrokeStyle(1, STYLE.health.emptyStroke, 1);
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
    this.setStat("time", this.timerText, this.formatTimer());
    this.updateHealth();
  }

  destroy(): void {
    EventBus.removeListener("game-state-changed", this.gameStateChangedHandler);
    if (this.root?.active) {
      this.root.destroy();
    }
  }
}
