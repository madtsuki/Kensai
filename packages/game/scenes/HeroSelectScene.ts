import * as Phaser from "phaser";
import { startRun } from "./startRun";
import { getAudioManager } from "../services/AudioManager";
import type { RunMode } from "../services/ApiService";
import { getPlatform } from "../platform";
import { MetaState } from "../state/MetaState";
import { HERO_PROFILES, heroFacesetKey, PLAYER_CHARACTER_ID, V1_HERO_IDS } from "../content/heroes";
import { getTalentTree } from "../content/talents";
import { getUnlock, isHeroUnlocked, requirementLabel, UNLOCKS } from "../shared/meta";
import { medalCount } from "../shared/medals";
import { HUD_ACCENT_COLOR, HUD_FONT_FAMILY, HUD_LABEL_COLOR, HUD_SCORE_COLOR, HUD_VALUE_COLOR, LOOT_STYLE } from "../config/ui";
import type { ItemSlot } from "../shared/loot/catalog";
import { describeItem, itemName, type ItemInstance } from "../shared/loot/items";
import { TIER_COUNT } from "../shared/loot/tiers";

export interface HeroSelectData {
  readonly mode: RunMode;
}

const CARD_WIDTH = 260;
const CARD_HEIGHT = 320;
/** Horizontal gap between the tier, weapon and relic pickers. */
const LOADOUT_SPACING = 360;

type PointerDownArgs = [Phaser.Input.Pointer, number, number, Phaser.Types.Input.EventData];

/** Skins the player owns for a hero, starting with the hero's own look. */
function ownedSkins(heroId: string, unlocks: readonly string[]): string[] {
  const skins = UNLOCKS.filter((unlock) => unlock.kind === "skin" && unlock.heroId === heroId && unlocks.includes(unlock.id));
  return [heroId, ...skins.flatMap((unlock) => (unlock.characterId === undefined ? [] : [unlock.characterId]))];
}

/** Pick a hero (and skin), unlock heroes with souls, then start the run. */
export class HeroSelectScene extends Phaser.Scene {
  private starting = false;
  private message: Phaser.GameObjects.Text | null = null;
  private mode: RunMode = "standard";

  constructor() {
    super({ key: "HeroSelectScene" });
  }

  init(data: Partial<HeroSelectData>) {
    this.mode = data.mode ?? "standard";
  }

  create() {
    this.starting = false;
    this.cameras.main.setBackgroundColor("#0a0a0f");
    this.render();
  }

  private render(): void {
    this.children.removeAll(true);
    const meta = MetaState.get();
    const unlocks = meta.getUnlocks();
    const centerX = this.scale.width / 2;
    const centerY = this.scale.height / 2;

    this.add
      .text(centerX, 100, this.mode === "daily" ? "Daily Run: choose your hero" : "Choose your hero", { fontSize: "32px", color: HUD_SCORE_COLOR, fontFamily: HUD_FONT_FAMILY, fontStyle: "bold" })
      .setOrigin(0.5, 0.5);
    this.add
      .text(centerX, 140, `${meta.getSouls()} souls`, { fontSize: "14px", color: "#b35cff", fontFamily: HUD_FONT_FAMILY })
      .setOrigin(0.5, 0.5);
    // Daily runs are an equal start: no tiers, no gear. itch.io builds are offline, so no loot either.
    if (this.mode === "standard" && getPlatform().id !== "itch") this.renderLoadout(centerX, 190);

    const selected = meta.getSelectedHeroId() ?? PLAYER_CHARACTER_ID;
    const gap = 40;
    const rowWidth = V1_HERO_IDS.length * CARD_WIDTH + (V1_HERO_IDS.length - 1) * gap;
    V1_HERO_IDS.forEach((heroId, index) => {
      const hero = HERO_PROFILES[heroId];
      if (hero === undefined) return;
      const x = centerX - rowWidth / 2 + index * (CARD_WIDTH + gap) + CARD_WIDTH / 2;
      const unlocked = isHeroUnlocked(heroId, unlocks);
      const card = this.add
        .rectangle(x, centerY + 30, CARD_WIDTH, CARD_HEIGHT, unlocked ? 0x13131f : 0x0a0a10, 1)
        .setStrokeStyle(2, heroId === selected && unlocked ? 0x00d4aa : 0x2a2a3e)
        .setInteractive({ useHandCursor: true });
      const skin = meta.getSkin(heroId);
      this.add.image(x, centerY - 70, heroFacesetKey(skin)).setScale(2.5).setAlpha(unlocked ? 1 : 0.35);
      this.add
        .text(x, centerY + 10, hero.displayName, { fontSize: "20px", color: unlocked ? HUD_ACCENT_COLOR : HUD_LABEL_COLOR, fontFamily: HUD_FONT_FAMILY, fontStyle: "bold" })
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
        .text(x, centerY + 120, getTalentTree(hero.talentTreeId ?? "ninja").name, { fontSize: "10px", color: HUD_LABEL_COLOR, fontFamily: HUD_FONT_FAMILY })
        .setOrigin(0.5, 0.5);

      if (unlocked) {
        const skins = ownedSkins(heroId, unlocks);
        if (skins.length > 1) {
          const skinLabel = this.add
            .text(x, centerY + 150, `Skin: ${HERO_PROFILES[skin]?.displayName ?? skin}  ⟳`, { fontSize: "11px", color: "#ffd23f", fontFamily: HUD_FONT_FAMILY })
            .setOrigin(0.5, 0.5)
            .setInteractive({ useHandCursor: true });
          // The skin label sits on top of the card, so it is hit first; stop the card from also starting the run.
          skinLabel.on("pointerdown", (...args: PointerDownArgs) => {
            args[3].stopPropagation();
            const next = skins[(skins.indexOf(skin) + 1) % skins.length] ?? heroId;
            meta.selectSkin(heroId, next);
            this.render();
          });
        }
        const exclusive = UNLOCKS.find((unlock) => unlock.heroId === heroId && unlock.requirement !== undefined && !unlocks.includes(unlock.id));
        if (exclusive?.requirement !== undefined) {
          const progress = Math.min(medalCount(meta.getMedalTotals(), exclusive.requirement.medal), exclusive.requirement.count);
          this.add
            .text(x, centerY + 168, `Exclusive ${exclusive.name}: ${requirementLabel(exclusive) ?? ""} (${progress}/${exclusive.requirement.count})`, {
              fontSize: "9px",
              color: HUD_LABEL_COLOR,
              fontFamily: HUD_FONT_FAMILY,
            })
            .setOrigin(0.5, 0.5);
        }
        card.on("pointerdown", () => this.choose(heroId));
      } else {
        const unlock = getUnlock(`hero:${heroId}`);
        const cost = unlock?.cost ?? 0;
        this.add
          .text(x, centerY + 150, `Locked · unlock for ${cost} souls`, { fontSize: "12px", color: "#b35cff", fontFamily: HUD_FONT_FAMILY })
          .setOrigin(0.5, 0.5);
        card.on("pointerdown", () => void this.unlockHero(heroId));
      }
      card.on("pointerover", () => card.setFillStyle(0x1c1c2e, 1));
      card.on("pointerout", () => card.setFillStyle(unlocked ? 0x13131f : 0x0a0a10, 1));
    });

    this.message = this.add
      .text(centerX, this.scale.height - 100, "", { fontSize: "13px", color: "#ff4466", fontFamily: HUD_FONT_FAMILY })
      .setOrigin(0.5, 0.5);

    const back = this.add
      .text(centerX, this.scale.height - 60, "Back", { fontSize: "16px", color: "#ffaa00", fontFamily: HUD_FONT_FAMILY })
      .setOrigin(0.5, 0.5)
      .setInteractive({ useHandCursor: true });
    back.on("pointerdown", () => {
      getAudioManager(this)?.playSfx("menuCancel");
      this.scene.start("MenuScene");
    });
  }

  /** Tier and gear for the next standard run; each label cycles on click. */
  private renderLoadout(centerX: number, y: number): void {
    const meta = MetaState.get();
    const tier = meta.getSelectedTier();
    const maxTier = meta.getMaxTier();
    if (maxTier > 1) {
      this.cycler(centerX - LOADOUT_SPACING, y, `Tier ${tier} of ${maxTier}  ⟳`, HUD_ACCENT_COLOR, () => meta.selectTier((tier % maxTier) + 1));
    } else {
      this.add.text(centerX - LOADOUT_SPACING, y, "Tier 1", { fontSize: "13px", color: HUD_ACCENT_COLOR, fontFamily: HUD_FONT_FAMILY }).setOrigin(0.5, 0.5);
    }
    const hint = maxTier >= TIER_COUNT ? "Highest tier unlocked" : `Win a run on tier ${maxTier} to unlock tier ${maxTier + 1}`;
    this.add.text(centerX - LOADOUT_SPACING, y + 18, hint, { fontSize: "9px", color: HUD_LABEL_COLOR, fontFamily: HUD_FONT_FAMILY }).setOrigin(0.5, 0.5);
    this.renderSlot("weapon", "Weapon", centerX, y);
    this.renderSlot("relic", "Relic", centerX + LOADOUT_SPACING, y);
  }

  private renderSlot(slot: ItemSlot, title: string, x: number, y: number): void {
    const meta = MetaState.get();
    const owned = [...meta.getItems()].filter((item) => item.slot === slot).sort((first, second) => second.itemLevel - first.itemLevel);
    const equipped = meta.getEquippedItem(slot);
    if (owned.length === 0) {
      this.add.text(x, y, `${title}: none yet`, { fontSize: "13px", color: HUD_LABEL_COLOR, fontFamily: HUD_FONT_FAMILY }).setOrigin(0.5, 0.5);
      this.add.text(x, y + 18, "Bosses drop loot on standard runs", { fontSize: "9px", color: HUD_LABEL_COLOR, fontFamily: HUD_FONT_FAMILY }).setOrigin(0.5, 0.5);
      return;
    }
    const options: Array<ItemInstance | null> = [null, ...owned];
    const label = equipped === null ? `${title}: none` : `${title}: ${itemName(equipped)} (ilvl ${equipped.itemLevel})`;
    const color = equipped === null ? HUD_VALUE_COLOR : LOOT_STYLE.rarityTextColors[equipped.rarity];
    this.cycler(x, y, `${label}  ⟳`, color, () => {
      const index = options.findIndex((option) => option?.id === equipped?.id);
      const next = options[(index + 1) % options.length] ?? null;
      meta.equip(slot, next?.id ?? null);
    });
    if (equipped !== null) {
      this.add
        .text(x, y + 18, describeItem(equipped).join(" · "), {
          fontSize: "9px",
          color: HUD_LABEL_COLOR,
          fontFamily: HUD_FONT_FAMILY,
          align: "center",
          wordWrap: { width: LOADOUT_SPACING - 30 },
        })
        .setOrigin(0.5, 0);
    }
  }

  private cycler(x: number, y: number, text: string, color: string, onCycle: () => void): void {
    const label = this.add
      .text(x, y, text, { fontSize: "13px", color, fontFamily: HUD_FONT_FAMILY })
      .setOrigin(0.5, 0.5)
      .setInteractive({ useHandCursor: true });
    label.on("pointerdown", (...args: PointerDownArgs) => {
      args[3].stopPropagation();
      getAudioManager(this)?.playSfx("menuAccept");
      onCycle();
      this.render();
    });
  }

  private async unlockHero(heroId: string): Promise<void> {
    const unlock = getUnlock(`hero:${heroId}`);
    if (unlock === undefined) return;
    if (MetaState.get().getSouls() < unlock.cost) {
      this.message?.setText(`Need ${unlock.cost} souls. Earn souls by clearing rooms, floors and bosses.`);
      return;
    }
    try {
      const profile = await getPlatform().purchaseUnlock(unlock.id);
      if (profile === null) {
        this.message?.setText("Sign-in required to unlock heroes.");
        return;
      }
      MetaState.get().applyServerProfile(profile);
      getAudioManager(this)?.playSfx("levelUp");
      this.render();
    } catch (error) {
      console.warn("Unlock failed", error);
      this.message?.setText("Could not unlock right now.");
    }
  }

  private choose(heroId: string): void {
    if (this.starting) return;
    this.starting = true;
    getAudioManager(this)?.playSfx("menuAccept");
    MetaState.get().selectHero(heroId);
    void startRun(this, heroId, this.mode);
  }
}
