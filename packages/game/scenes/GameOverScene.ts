import * as Phaser from "phaser";
import { RunState } from "../state/RunState";
import { startRun } from "./startRun";
import { getPlatform } from "../platform";
import { Analytics } from "../services/Analytics";
import { MetaState } from "../state/MetaState";
import { getAudioManager } from "../services/AudioManager";
import { GAME_OVER_STYLE, HUD_FONT_FAMILY, HUD_LABEL_COLOR, LOOT_STYLE } from "../config/ui";
import { formatMedalSummary } from "../shared/medals";
import { itemName, type ItemInstance } from "../shared/loot/items";
import { itemIconKey } from "../shared/loot/catalog";
import { heroAnimationPrefix } from "../content/heroes";
import type { RunMode } from "../services/ApiService";
import { NeonBackdrop } from "../ui/NeonBackdrop";
import { onSceneTeardown } from "./sceneTeardown";

/** Most loot lines listed; the rest are summed up as "+N more". */
const MAX_LOOT_LINES = 5;
const STYLE = GAME_OVER_STYLE;

export interface GameOverData {
  score?: number;
  rank?: number | null;
  victory?: boolean;
  soulsEarned?: number;
  runId?: string | null;
  /** Items the server granted for the banked floors. */
  drops?: readonly ItemInstance[];
  /** Retry replays the same hero and mode (tier and loadout come from MetaState). */
  heroId?: string;
  mode?: RunMode;
}

interface ResultButton {
  readonly label: string;
  readonly color: string;
  readonly frame: Phaser.GameObjects.Graphics;
  readonly text: Phaser.GameObjects.Text;
  readonly onClick: () => void;
}

interface StatCard {
  readonly label: string;
  readonly value: string;
  readonly color: string;
  /** Count up from 0 to this number instead of showing value at once. */
  readonly countTo?: number;
}

export class GameOverScene extends Phaser.Scene {
  private starting = false;
  private retryHeroId: string | undefined = undefined;
  private retryMode: RunMode = "standard";
  private backdrop: NeonBackdrop | null = null;
  private buttons: ResultButton[] = [];
  private selectedIndex = 0;

  constructor() {
    super({ key: "GameOverScene" });
  }

  create(data: GameOverData) {
    this.starting = false;
    this.retryHeroId = data.heroId;
    this.retryMode = data.mode ?? "standard";
    this.buttons = [];
    this.selectedIndex = 0;
    const victory = data.victory === true;
    // Died on an endless floor after beating the campaign: still a gold screen.
    const conquered = !victory && RunState.get().isVictory();
    const theme = victory || conquered ? STYLE.victory : STYLE.defeat;
    this.cameras.main.setBackgroundColor("#07060f");
    onSceneTeardown(this, () => {
      this.input.keyboard?.off("keydown", this.onKeyDown);
      this.input.gamepad?.off("down", this.onGamepadDown);
    });

    getAudioManager(this)?.stopMusic();
    getAudioManager(this)?.playSfx("gameOver");

    this.backdrop = new NeonBackdrop(this, theme.backdrop);
    const centerX = this.scale.width / 2;
    const gameState = RunState.get();
    const score = data.score ?? gameState.getScore();
    const rank = data.rank ?? null;

    this.createTitle(centerX, victory, conquered, gameState);
    const soulsText = this.createCards(centerX, [
      { label: "SCORE", value: "0", color: STYLE.cards.scoreColor, countTo: score },
      { label: "FLOORS", value: String(gameState.getFloorsCleared()), color: STYLE.cards.floorsColor },
      { label: "RANK", value: rank === null ? "—" : `#${rank}`, color: rank === null ? STYLE.cards.emptyColor : STYLE.cards.rankColor },
      { label: "SOULS", value: `+${data.soulsEarned ?? 0}`, color: STYLE.cards.soulsColor },
    ]);
    this.offerDoubleSouls(centerX, data, soulsText);

    const medals = formatMedalSummary(gameState.getMedals(), 5);
    if (medals !== "") {
      this.add
        .text(centerX, STYLE.medalsY, medals, { fontSize: "13px", color: STYLE.medalsColor, fontFamily: HUD_FONT_FAMILY })
        .setOrigin(0.5, 0.5)
        .setShadow(0, 0, STYLE.medalsColor, 8, true, true);
    }

    this.renderLoot(data.drops ?? [], centerX, STYLE.lootTop);
    this.createHero(centerX, victory, gameState);
    this.createButtons(centerX);
    this.select(0);

    this.input.keyboard?.on("keydown", this.onKeyDown);
    this.input.gamepad?.on("down", this.onGamepadDown);
    this.cameras.main.fadeIn(450, 7, 6, 15);
  }

  update(time: number, delta: number): void {
    this.backdrop?.update(time, delta);
  }

  private createTitle(centerX: number, victory: boolean, conquered: boolean, gameState: RunState): void {
    const theme = victory || conquered ? STYLE.victory : STYLE.defeat;
    const kicker = conquered ? STYLE.endless.kicker : theme.kicker;
    const titleText = conquered ? `${STYLE.endless.title} ${gameState.getFloor()}` : theme.title;
    this.add
      .text(centerX, STYLE.kickerY, kicker, { fontSize: "16px", color: theme.color, fontFamily: HUD_FONT_FAMILY, fontStyle: "bold" })
      .setOrigin(0.5, 0.5)
      .setLetterSpacing(4);
    const title = this.add
      .text(centerX, STYLE.titleY, titleText, {
        fontSize: STYLE.titleFontSize,
        color: theme.titleFill,
        fontFamily: HUD_FONT_FAMILY,
        fontStyle: "bold",
        stroke: theme.stroke,
        strokeThickness: 4,
      })
      .setOrigin(0.5, 0.5)
      .setLetterSpacing(8)
      .setShadow(0, 0, theme.color, 26, true, true)
      .setScale(1.25)
      .setAlpha(0);
    this.tweens.add({ targets: title, scale: 1, alpha: 1, duration: 420, ease: "Back.easeOut" });
    this.tweens.add({ targets: title, alpha: 0.85, duration: 1400, yoyo: true, repeat: -1, ease: "Sine.easeInOut", delay: 500 });

    // Sword slash under the title, sweeping out from the middle.
    const slash = this.add.graphics({ x: centerX, y: STYLE.titleY + 54 });
    const color = Phaser.Display.Color.HexStringToColor(theme.color).color;
    slash.fillStyle(color, 1).fillTriangle(-300, 2, 300, -2, 300, 2);
    slash.fillStyle(0xffffff, 0.8).fillTriangle(-200, 1.5, 300, -1, 300, 0);
    slash.setScale(0, 1);
    this.tweens.add({ targets: slash, scaleX: 1, duration: 500, delay: 250, ease: "Cubic.easeOut" });

    const details = [gameState.hero.displayName, gameState.tier > 1 ? `Tier ${gameState.tier}` : "", this.retryMode === "daily" ? "Daily Run" : ""];
    this.add
      .text(centerX, STYLE.subtitleY, details.filter((part) => part !== "").join("  ·  ").toUpperCase(), {
        fontSize: "13px",
        color: STYLE.subtitleColor,
        fontFamily: HUD_FONT_FAMILY,
      })
      .setOrigin(0.5, 0.5)
      .setLetterSpacing(3);
  }

  /** One framed card per stat. The score counts up. Returns the souls value text. */
  private createCards(centerX: number, cards: readonly StatCard[]): Phaser.GameObjects.Text | null {
    const { width, height, gap, y } = STYLE.cards;
    const totalWidth = cards.length * width + (cards.length - 1) * gap;
    let soulsText: Phaser.GameObjects.Text | null = null;
    cards.forEach((card, index) => {
      const cardX = centerX - totalWidth / 2 + index * (width + gap) + width / 2;
      const color = Phaser.Display.Color.HexStringToColor(card.color).color;
      const frame = this.add.graphics({ x: cardX, y });
      frame.fillStyle(STYLE.cards.fill, STYLE.cards.fillAlpha).fillRect(-width / 2, -height / 2, width, height);
      frame.lineStyle(1, color, STYLE.cards.frameAlpha).strokeRect(-width / 2, -height / 2, width, height);
      this.drawCorners(frame, width, height, color);
      const label = this.add
        .text(cardX, y - 28, card.label, { fontSize: "11px", color: STYLE.cards.labelColor, fontFamily: HUD_FONT_FAMILY, fontStyle: "bold" })
        .setOrigin(0.5, 0.5)
        .setLetterSpacing(4);
      const value = this.add
        .text(cardX, y + 10, card.value, { fontSize: "34px", color: card.color, fontFamily: HUD_FONT_FAMILY, fontStyle: "bold" })
        .setOrigin(0.5, 0.5)
        .setShadow(0, 0, card.color, 12, true, true);
      for (const target of [frame, label, value]) {
        target.setAlpha(0);
        this.tweens.add({ targets: target, alpha: 1, duration: 300, delay: 350 + index * 90 });
      }
      if (card.countTo !== undefined) this.countUp(value, card.countTo);
      if (card.label === "SOULS") soulsText = value;
    });
    return soulsText;
  }

  private countUp(text: Phaser.GameObjects.Text, target: number): void {
    const counter = { value: 0 };
    this.tweens.add({
      targets: counter,
      value: target,
      duration: Math.min(1400, 400 + target),
      delay: 450,
      ease: "Cubic.easeOut",
      onUpdate: () => text.setText(String(Math.round(counter.value))),
      onComplete: () => text.setText(String(target)),
    });
  }

  /** Corner ticks, as on the HUD's floor badge. */
  private drawCorners(frame: Phaser.GameObjects.Graphics, width: number, height: number, color: number): void {
    const tick = 9;
    frame.lineStyle(2, color, 1);
    for (const [cornerX, cornerY, directionX, directionY] of [
      [-width / 2, -height / 2, 1, 1],
      [width / 2, -height / 2, -1, 1],
      [-width / 2, height / 2, 1, -1],
      [width / 2, height / 2, -1, -1],
    ] as const) {
      frame.lineBetween(cornerX, cornerY, cornerX + tick * directionX, cornerY);
      frame.lineBetween(cornerX, cornerY, cornerX, cornerY + tick * directionY);
    }
  }

  /** "Double (watch ad)" under the souls card when the platform has a rewarded ad. */
  private offerDoubleSouls(centerX: number, data: GameOverData, soulsText: Phaser.GameObjects.Text | null): void {
    const soulsEarned = data.soulsEarned ?? 0;
    const runId = data.runId ?? null;
    const platform = getPlatform();
    if (soulsText === null || soulsEarned <= 0 || runId === null || !platform.canShowRewarded("doubleSouls")) return;
    const { width, gap, y, height } = STYLE.cards;
    const cardX = centerX + width * 1.5 + gap * 1.5;
    const doubleButton = this.add
      .text(cardX, y + height / 2 + 18, "▶ DOUBLE (WATCH AD)", { fontSize: "12px", color: "#ffd23f", fontFamily: HUD_FONT_FAMILY, fontStyle: "bold" })
      .setOrigin(0.5, 0.5)
      .setInteractive({ useHandCursor: true });
    doubleButton.once("pointerdown", () => {
      doubleButton.setText("Ad playing...");
      Analytics.track("ad_shown", { placement: "doubleSouls" });
      void platform.showRewardedAd("doubleSouls").then(async (result) => {
        if (result !== "completed") {
          doubleButton.setText("Ad unavailable");
          return;
        }
        Analytics.track("ad_completed", { placement: "doubleSouls" });
        const claimed = await platform.claimDoubleSouls(runId).catch(() => null);
        if (claimed === null) {
          doubleButton.setText("Could not double");
          return;
        }
        MetaState.get().setSouls(claimed.souls);
        soulsText.setText(`+${soulsEarned * 2}`);
        doubleButton.destroy();
      });
    });
  }

  /** The run's hero on the grid floor: fallen on defeat, marching on victory. */
  private createHero(centerX: number, victory: boolean, gameState: RunState): void {
    const prefix = heroAnimationPrefix(MetaState.get().getSkin(gameState.hero.id));
    const texture = victory ? `${prefix}-walk` : `${prefix}-idle`;
    if (!this.textures.exists(texture)) return;
    const y = STYLE.buttons.y - 96;
    this.add.ellipse(centerX, y + 30, 120, 22, 0x000000, 0.45);
    const hero = this.add.sprite(centerX, y, texture, 0).setScale(4);
    if (victory) {
      if (this.anims.exists(`${prefix}-walk-down`)) hero.play({ key: `${prefix}-walk-down`, frameRate: 6 });
      this.tweens.add({ targets: hero, y: y - 8, duration: 500, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
      return;
    }
    hero.setTint(0x9a8090).setAngle(90).setAlpha(0);
    this.tweens.add({ targets: hero, alpha: 0.9, duration: 600, delay: 300 });
  }

  /** Items the run brought out, one line each with icon and rarity color. */
  private renderLoot(drops: readonly ItemInstance[], centerX: number, top: number): void {
    if (drops.length === 0) return;
    const lineHeight = STYLE.lootLineHeight;
    const lineCount = Math.min(drops.length, MAX_LOOT_LINES) + (drops.length > MAX_LOOT_LINES ? 2 : 1);
    this.add
      .rectangle(centerX, top - lineHeight / 2 - 4, 460, lineCount * lineHeight + 16, STYLE.cards.fill, STYLE.cards.fillAlpha)
      .setOrigin(0.5, 0)
      .setStrokeStyle(1, 0x3a2350, 1);
    this.add
      .text(centerX, top, "LOOT BROUGHT OUT", { fontSize: "11px", color: STYLE.cards.labelColor, fontFamily: HUD_FONT_FAMILY, fontStyle: "bold" })
      .setOrigin(0.5, 0.5)
      .setLetterSpacing(4);
    const shown = drops.slice(0, MAX_LOOT_LINES);
    shown.forEach((drop, index) => {
      const y = top + (index + 1) * lineHeight + 4;
      const color = LOOT_STYLE.rarityTextColors[drop.rarity];
      const text = this.add
        .text(centerX + 12, y, `${itemName(drop)} · ilvl ${drop.itemLevel}`, { fontSize: "14px", color, fontFamily: HUD_FONT_FAMILY })
        .setOrigin(0.5, 0.5)
        .setShadow(0, 0, color, 6, true, true);
      const icon = this.add.image(text.x - text.width / 2 - 14, y, itemIconKey(drop.baseId));
      icon.setScale(16 / Math.max(icon.width, icon.height, 1));
    });
    if (drops.length > shown.length) {
      this.add
        .text(centerX, top + (shown.length + 1) * lineHeight + 4, `+${drops.length - shown.length} more on your profile`, {
          fontSize: "11px",
          color: HUD_LABEL_COLOR,
          fontFamily: HUD_FONT_FAMILY,
        })
        .setOrigin(0.5, 0.5);
    }
  }

  private createButtons(centerX: number): void {
    const { width, height, gap, y } = STYLE.buttons;
    const entries = [
      { label: "Retry", color: STYLE.buttons.retryColor, onClick: () => this.onRetry() },
      { label: "Back to Menu", color: STYLE.buttons.menuColor, onClick: () => this.onMenu() },
    ];
    entries.forEach((entry, index) => {
      const buttonX = centerX + (index === 0 ? -1 : 1) * (width / 2 + gap / 2);
      const frame = this.add.graphics({ x: buttonX, y });
      const text = this.add
        .text(buttonX, y, entry.label, { fontSize: "22px", color: STYLE.buttons.idleColor, fontFamily: HUD_FONT_FAMILY, fontStyle: "bold" })
        .setOrigin(0.5, 0.5)
        .setLetterSpacing(2);
      const hitArea = this.add.zone(buttonX, y, width, height).setInteractive({ useHandCursor: true });
      hitArea.on("pointerover", () => this.select(index));
      hitArea.on("pointerdown", () => this.activate(index));
      for (const target of [frame, text]) {
        target.setAlpha(0);
        this.tweens.add({ targets: target, alpha: 1, duration: 300, delay: 700 + index * 90 });
      }
      this.buttons.push({ label: entry.label, color: entry.color, frame, text, onClick: entry.onClick });
    });
  }

  private select(index: number): void {
    const count = this.buttons.length;
    if (count === 0) return;
    this.selectedIndex = ((index % count) + count) % count;
    const { width, height } = STYLE.buttons;
    this.buttons.forEach((button, buttonIndex) => {
      const selected = buttonIndex === this.selectedIndex;
      const color = Phaser.Display.Color.HexStringToColor(button.color).color;
      const frame = button.frame;
      frame.clear();
      frame.fillStyle(selected ? color : 0xffffff, selected ? 0.14 : 0.04).fillRect(-width / 2, -height / 2, width, height);
      frame.lineStyle(1, selected ? color : 0x3a2350, selected ? 0.8 : 1).strokeRect(-width / 2, -height / 2, width, height);
      if (selected) this.drawCorners(frame, width, height, color);
      button.text
        .setText(selected ? `▶ ${button.label}` : button.label)
        .setColor(selected ? button.color : STYLE.buttons.idleColor)
        .setShadow(0, 0, button.color, selected ? 14 : 0, true, true);
    });
  }

  private activate(index: number): void {
    const button = this.buttons[index];
    if (button === undefined || this.starting) return;
    getAudioManager(this)?.playSfx("menuAccept");
    button.onClick();
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (this.starting) return;
    switch (event.code) {
      case "ArrowLeft":
      case "ArrowUp":
      case "KeyA":
      case "KeyW":
        this.select(this.selectedIndex - 1);
        return;
      case "ArrowRight":
      case "ArrowDown":
      case "KeyD":
      case "KeyS":
        this.select(this.selectedIndex + 1);
        return;
      case "Enter":
      case "Space":
        this.activate(this.selectedIndex);
        return;
      default:
        return;
    }
  };

  /** D-pad moves, A (button 0) confirms. Standard gamepad mapping. */
  private readonly onGamepadDown = (pad: Phaser.Input.Gamepad.Gamepad, button: Phaser.Input.Gamepad.Button): void => {
    if (!pad.connected || this.starting) return;
    if (button.index === 12 || button.index === 14) this.select(this.selectedIndex - 1);
    else if (button.index === 13 || button.index === 15) this.select(this.selectedIndex + 1);
    else if (button.index === 0) this.activate(this.selectedIndex);
  };

  private onRetry(): void {
    if (this.starting) return;
    this.starting = true;
    void getPlatform()
      .showInterstitial()
      .finally(() => void startRun(this, this.retryHeroId, this.retryMode));
  }

  private onMenu() {
    if (this.starting) return;
    this.starting = true;
    void getPlatform()
      .showInterstitial()
      .finally(() => this.scene.start("MenuScene"));
  }
}
