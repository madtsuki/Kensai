import * as Phaser from "phaser";
import { getAudioManager } from "../services/AudioManager";
import { HUD_SCORE_COLOR, HUD_FONT_FAMILY } from "../config/ui";
import { EventBus } from "../EventBus";
import { markTestHookReady } from "../testing/testHook";
import { LeaderboardPanel } from "../ui/LeaderboardPanel";
import { MetaState } from "../state/MetaState";
import type { HeroSelectData } from "./HeroSelectScene";

interface MenuButton {
  readonly label: string;
  readonly color: string;
  readonly onClick: () => void;
}

export class MenuScene extends Phaser.Scene {
  private starting = false;
  private leaderboard: LeaderboardPanel | null = null;

  constructor() {
    super({ key: "MenuScene" });
  }

  create() {
    this.starting = false;
    this.cameras.main.setBackgroundColor("#0a0a0f");
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.leaderboard?.destroy();
      this.leaderboard = null;
    });

    getAudioManager(this)?.playMusic("menu");

    const centerX = this.scale.width / 2;
    const centerY = this.scale.height / 2;

    this.add
      .text(centerX, 120, "Kensai", { fontSize: "48px", color: HUD_SCORE_COLOR, fontFamily: HUD_FONT_FAMILY, fontStyle: "bold" })
      .setOrigin(0.5, 0.5);
    this.add
      .text(centerX, 170, `${MetaState.get().getSouls()} souls`, { fontSize: "14px", color: "#b35cff", fontFamily: HUD_FONT_FAMILY })
      .setOrigin(0.5, 0.5);

    const buttons: MenuButton[] = [
      { label: "Play", color: "#39ff14", onClick: () => this.openHeroSelect("standard") },
      { label: "Daily Run", color: "#ffd23f", onClick: () => this.openHeroSelect("daily") },
      { label: "Leaderboard", color: "#4aa3ff", onClick: () => this.openLeaderboard() },
    ];
    buttons.forEach((button, index) => {
      const text = this.add
        .text(centerX, centerY - 60 + index * 56, button.label, { fontSize: "24px", color: button.color, fontFamily: HUD_FONT_FAMILY })
        .setOrigin(0.5, 0.5)
        .setInteractive({ useHandCursor: true });
      text.on("pointerdown", () => {
        getAudioManager(this)?.playSfx("menuAccept");
        button.onClick();
      });
    });
    this.add
      .text(centerX, centerY + 110, "Daily Run: one seed for everyone today. Same floors, same enemies.", {
        fontSize: "11px",
        color: "#666",
        fontFamily: HUD_FONT_FAMILY,
      })
      .setOrigin(0.5, 0.5);

    EventBus.emit("current-scene-ready", this);
    markTestHookReady();
  }

  private openHeroSelect(mode: HeroSelectData["mode"]): void {
    if (this.starting || this.leaderboard !== null) return;
    this.starting = true;
    const data: HeroSelectData = { mode };
    this.scene.start("HeroSelectScene", data);
  }

  private openLeaderboard(): void {
    if (this.leaderboard !== null) return;
    this.leaderboard = new LeaderboardPanel(this, () => {
      this.leaderboard?.destroy();
      this.leaderboard = null;
    });
    this.leaderboard.show();
  }
}
