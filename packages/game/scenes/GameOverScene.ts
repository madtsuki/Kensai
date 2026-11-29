import * as Phaser from "phaser";
import { RunState } from "../state/RunState";
import { startRun } from "./startRun";
import { getPlatform } from "../platform";
import { Analytics } from "../services/Analytics";
import { MetaState } from "../state/MetaState";
import { getAudioManager } from "../services/AudioManager";
import {
  HUD_SCORE_COLOR,
  HUD_FONT_FAMILY,
  HUD_LABEL_COLOR,
  HUD_ACCENT_COLOR,
  LOOT_STYLE,
} from "../config/ui";

/** Most loot lines listed; the rest are summed up as "+N more". */
const MAX_LOOT_LINES = 5;
const LOOT_LINE_HEIGHT = 20;
import { formatMedalSummary } from "../shared/medals";
import { itemName, type ItemInstance } from "../shared/loot/items";
import { itemIconKey } from "../shared/loot/catalog";
import type { RunMode } from "../services/ApiService";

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

export class GameOverScene extends Phaser.Scene {
  private starting = false;
  private retryHeroId: string | undefined = undefined;
  private retryMode: RunMode = "standard";

  constructor() {
    super({ key: "GameOverScene" });
  }

  create(data: GameOverData) {
    this.starting = false;
    this.retryHeroId = data.heroId;
    this.retryMode = data.mode ?? "standard";
    this.cameras.main.setBackgroundColor("#0a0a0f");

    getAudioManager(this)?.stopMusic();
    getAudioManager(this)?.playSfx("gameOver");

    const centerX = this.scale.width / 2;
    const centerY = this.scale.height / 2;

    const score = data.score ?? RunState.get().getScore();
    const rank = data.rank ?? null;
    const gameState = RunState.get();
    const floorsCleared = gameState.getFloorsCleared();

    // Title: the full descent, a death in the endless floors after a victory, or a plain death.
    const conquered = data.victory !== true && gameState.isVictory();
    this.add
      .text(centerX, 120, data.victory === true ? "Victory!" : conquered ? `Fell on floor ${gameState.getFloor()}` : "Game Over", {
        fontSize: "36px",
        color: data.victory === true || conquered ? "#ffd23f" : "#ff4444",
        fontFamily: HUD_FONT_FAMILY,
        fontStyle: "bold",
      })
      .setOrigin(0.5, 0.5);
    if (gameState.tier > 1) {
      this.add
        .text(centerX, 152, `Tier ${gameState.tier}`, { fontSize: "14px", color: HUD_LABEL_COLOR, fontFamily: HUD_FONT_FAMILY })
        .setOrigin(0.5, 0.5);
    }

    // Score
    this.add
      .text(centerX, centerY - 60, `Score: ${score}`, {
        fontSize: "28px",
        color: HUD_SCORE_COLOR,
        fontFamily: HUD_FONT_FAMILY,
      })
      .setOrigin(0.5, 0.5);

    const medals = formatMedalSummary(gameState.getMedals(), 5);
    if (medals !== "") {
      this.add
        .text(centerX, centerY - 100, medals, { fontSize: "13px", color: HUD_ACCENT_COLOR, fontFamily: HUD_FONT_FAMILY })
        .setOrigin(0.5, 0.5);
    }

    const soulsEarned = data.soulsEarned ?? 0;
    if (soulsEarned > 0) {
      const soulsText = this.add
        .text(centerX, centerY + 8, `+${soulsEarned} souls`, { fontSize: "16px", color: "#b35cff", fontFamily: HUD_FONT_FAMILY })
        .setOrigin(0.5, 0.5);
      const runId = data.runId ?? null;
      const platform = getPlatform();
      if (runId !== null && platform.canShowRewarded("doubleSouls")) {
        const doubleButton = this.add
          .text(centerX + 170, centerY + 8, "Double (watch ad)", { fontSize: "13px", color: "#ffd23f", fontFamily: HUD_FONT_FAMILY })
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
            soulsText.setText(`+${soulsEarned * 2} souls`);
            doubleButton.destroy();
          });
        });
      }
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

    const lootHeight = this.renderLoot(data.drops ?? [], centerX, centerY + 40);

    // Retry button
    const retryText = this.add
      .text(centerX, centerY + 40 + lootHeight, "Retry", {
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
      .text(centerX, centerY + 90 + lootHeight, "Back to Menu", {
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

  /** Items the run brought out, one line each with icon and rarity color. Returns the height used. */
  private renderLoot(drops: readonly ItemInstance[], centerX: number, top: number): number {
    if (drops.length === 0) return 0;
    this.add
      .text(centerX, top, "LOOT BROUGHT OUT", { fontSize: "11px", color: HUD_ACCENT_COLOR, fontFamily: HUD_FONT_FAMILY })
      .setOrigin(0.5, 0.5)
      .setLetterSpacing(3);
    const shown = drops.slice(0, MAX_LOOT_LINES);
    shown.forEach((drop, index) => {
      const y = top + (index + 1) * LOOT_LINE_HEIGHT + 4;
      const text = this.add
        .text(centerX + 12, y, `${itemName(drop)} · ilvl ${drop.itemLevel}`, {
          fontSize: "13px",
          color: LOOT_STYLE.rarityTextColors[drop.rarity],
          fontFamily: HUD_FONT_FAMILY,
        })
        .setOrigin(0.5, 0.5);
      const icon = this.add.image(text.x - text.width / 2 - 14, y, itemIconKey(drop.baseId));
      icon.setScale(16 / Math.max(icon.width, icon.height, 1));
    });
    let lines = shown.length + 1;
    if (drops.length > shown.length) {
      this.add
        .text(centerX, top + lines * LOOT_LINE_HEIGHT + 4, `+${drops.length - shown.length} more on your profile`, {
          fontSize: "11px",
          color: HUD_LABEL_COLOR,
          fontFamily: HUD_FONT_FAMILY,
        })
        .setOrigin(0.5, 0.5);
      lines += 1;
    }
    return lines * LOOT_LINE_HEIGHT + 16;
  }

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
