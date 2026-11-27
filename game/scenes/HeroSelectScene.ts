import * as Phaser from "phaser";
import { startRun } from "./startRun";
import { getAudioManager } from "../services/AudioManager";
import { MetaState } from "../state/MetaState";
import { HERO_PROFILES, heroFacesetKey, PLAYER_CHARACTER_ID, V1_HERO_IDS } from "../content/heroes";
import { getTalentTree } from "../content/talents";
import { HUD_ACCENT_COLOR, HUD_FONT_FAMILY, HUD_LABEL_COLOR, HUD_SCORE_COLOR, HUD_VALUE_COLOR } from "../config/ui";

const CARD_WIDTH = 260;
const CARD_HEIGHT = 300;

/** Pick a hero, then start the run. */
export class HeroSelectScene extends Phaser.Scene {
  private starting = false;

  constructor() {
    super({ key: "HeroSelectScene" });
  }

  create() {
    this.starting = false;
    this.cameras.main.setBackgroundColor("#0a0a0f");
    const centerX = this.scale.width / 2;
    const centerY = this.scale.height / 2;

    this.add
      .text(centerX, 110, "Choose your hero", { fontSize: "32px", color: HUD_SCORE_COLOR, fontFamily: HUD_FONT_FAMILY, fontStyle: "bold" })
      .setOrigin(0.5, 0.5);

    const selected = MetaState.get().getSelectedHeroId() ?? PLAYER_CHARACTER_ID;
    const gap = 40;
    const rowWidth = V1_HERO_IDS.length * CARD_WIDTH + (V1_HERO_IDS.length - 1) * gap;
    V1_HERO_IDS.forEach((heroId, index) => {
      const hero = HERO_PROFILES[heroId];
      if (hero === undefined) return;
      const x = centerX - rowWidth / 2 + index * (CARD_WIDTH + gap) + CARD_WIDTH / 2;
      const isSelected = heroId === selected;
      const card = this.add
        .rectangle(x, centerY + 20, CARD_WIDTH, CARD_HEIGHT, 0x13131f, 1)
        .setStrokeStyle(2, isSelected ? 0x00d4aa : 0x2a2a3e)
        .setInteractive({ useHandCursor: true });
      this.add.image(x, centerY - 70, heroFacesetKey(heroId)).setScale(2.5);
      this.add
        .text(x, centerY + 10, hero.displayName, { fontSize: "20px", color: HUD_ACCENT_COLOR, fontFamily: HUD_FONT_FAMILY, fontStyle: "bold" })
        .setOrigin(0.5, 0.5);
      this.add
        .text(x, centerY + 40, hero.description ?? "", {
          fontSize: "12px",
          color: HUD_VALUE_COLOR,
          fontFamily: HUD_FONT_FAMILY,
          align: "center",
          wordWrap: { width: CARD_WIDTH - 30 },
        })
        .setOrigin(0.5, 0);
      this.add
        .text(x, centerY + 140, getTalentTree(hero.talentTreeId ?? "ninja").name, { fontSize: "10px", color: HUD_LABEL_COLOR, fontFamily: HUD_FONT_FAMILY })
        .setOrigin(0.5, 0.5);

      card.on("pointerover", () => card.setFillStyle(0x1c1c2e, 1));
      card.on("pointerout", () => card.setFillStyle(0x13131f, 1));
      card.on("pointerdown", () => this.choose(heroId));
    });

    const back = this.add
      .text(centerX, this.scale.height - 60, "Back", { fontSize: "16px", color: "#ffaa00", fontFamily: HUD_FONT_FAMILY })
      .setOrigin(0.5, 0.5)
      .setInteractive({ useHandCursor: true });
    back.on("pointerdown", () => {
      getAudioManager(this)?.playSfx("menuCancel");
      this.scene.start("MenuScene");
    });
  }

  private choose(heroId: string): void {
    if (this.starting) return;
    this.starting = true;
    getAudioManager(this)?.playSfx("menuAccept");
    MetaState.get().selectHero(heroId);
    void startRun(this, heroId);
  }
}
