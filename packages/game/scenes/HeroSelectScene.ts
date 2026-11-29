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
import { HUD_ACCENT_COLOR, HUD_FONT_FAMILY, HUD_LABEL_COLOR, HUD_VALUE_COLOR, LOOT_STYLE, MENU_SCREEN_STYLE, NEON } from "../config/ui";
import type { ItemSlot } from "../shared/loot/catalog";
import { describeItem, itemName, type ItemInstance } from "../shared/loot/items";
import { TIER_COUNT } from "../shared/loot/tiers";
import { MenuScreenKit } from "../ui/MenuScreenKit";
import { drawPanel } from "../ui/neon";
import { TalentTreeOverlay } from "../ui/TalentTreeOverlay";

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
  private kit: MenuScreenKit | null = null;
  private notice = "";
  private mode: RunMode = "standard";
  private talents: TalentTreeOverlay | null = null;

  constructor() {
    super({ key: "HeroSelectScene" });
  }

  init(data: Partial<HeroSelectData>) {
    this.mode = data.mode ?? "standard";
    this.notice = "";
  }

  create() {
    this.starting = false;
    this.kit = new MenuScreenKit(this);
    this.talents = new TalentTreeOverlay(this, { onClose: () => this.talents?.hide() });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.kit?.clear();
      this.kit = null;
      this.talents?.destroy();
      this.talents = null;
    });
    this.render();
  }

  update(time: number, delta: number): void {
    this.kit?.update(time, delta);
  }

  private render(): void {
    const kit = this.kit;
    if (kit === null) return;
    kit.clear();
    const meta = MetaState.get();
    const unlocks = meta.getUnlocks();
    const centerX = kit.centerX;
    const centerY = this.scale.height / 2;

    const daily = this.mode === "daily";
    kit.title(daily ? "Daily Run" : "Choose your hero", `${meta.getSouls()} souls`, daily ? "今日  ·  ONE SEED FOR EVERYONE" : "選択  ·  CHOOSE YOUR BLADE");
    // Daily runs are an equal start: no tiers, no gear. itch.io builds are offline, so no loot either.
    if (this.mode === "standard" && getPlatform().id !== "itch") this.renderLoadout(kit, centerX, 190);

    const selected = meta.getSelectedHeroId() ?? PLAYER_CHARACTER_ID;
    const gap = 40;
    const rowWidth = V1_HERO_IDS.length * CARD_WIDTH + (V1_HERO_IDS.length - 1) * gap;
    V1_HERO_IDS.forEach((heroId, index) => {
      const hero = HERO_PROFILES[heroId];
      if (hero === undefined) return;
      const x = centerX - rowWidth / 2 + index * (CARD_WIDTH + gap) + CARD_WIDTH / 2;
      const cardY = centerY + 30;
      const unlocked = isHeroUnlocked(heroId, unlocks);
      const isSelected = heroId === selected && unlocked;
      const accent = unlocked ? (isSelected ? NEON.teal : NEON.pink) : NEON.purple;
      const frame = kit.panel(x, cardY, CARD_WIDTH, CARD_HEIGHT, isSelected ? accent : undefined, isSelected);
      const drawCard = (hovered: boolean): void => {
        drawPanel(frame, CARD_WIDTH, CARD_HEIGHT, isSelected || hovered ? { accent, corners: true, frameAlpha: hovered ? 0.9 : 0.6 } : {});
      };
      const card = kit.add(this.add.zone(x, cardY, CARD_WIDTH, CARD_HEIGHT).setInteractive({ useHandCursor: true }));
      const skin = meta.getSkin(heroId);
      kit.add(this.add.image(x, centerY - 70, heroFacesetKey(skin)).setScale(2.5).setAlpha(unlocked ? 1 : 0.35));
      kit
        .label(x, centerY + 10, hero.displayName.toUpperCase(), "20px", unlocked ? HUD_ACCENT_COLOR : HUD_LABEL_COLOR)
        .setFontStyle("bold")
        .setLetterSpacing(2)
        .setShadow(0, 0, HUD_ACCENT_COLOR, isSelected ? 10 : 0, true, true);
      kit.add(
        this.add
          .text(x, centerY + 40, hero.description ?? "", {
            fontSize: "12px",
            color: unlocked ? NEON.text.body : NEON.text.faint,
            fontFamily: HUD_FONT_FAMILY,
            align: "center",
            wordWrap: { width: CARD_WIDTH - 30 },
          })
          .setOrigin(0.5, 0)
      );
      const tree = getTalentTree(hero.talentTreeId ?? "ninja");
      kit.label(x, centerY + 112, tree.name.toUpperCase(), "10px", NEON.text.label).setLetterSpacing(3);
      // Sits on top of the card, so it is hit first; stop the card from also starting the run.
      const talentsLabel = kit.label(x, centerY + 130, "View talents  ›", "11px", HUD_ACCENT_COLOR).setInteractive({ useHandCursor: true });
      talentsLabel.on("pointerover", () => talentsLabel.setShadow(0, 0, HUD_ACCENT_COLOR, 10, true, true));
      talentsLabel.on("pointerout", () => talentsLabel.setShadow(0, 0, HUD_ACCENT_COLOR, 0, true, true));
      talentsLabel.on("pointerdown", (...args: PointerDownArgs) => {
        args[3].stopPropagation();
        getAudioManager(this)?.playSfx("menuAccept");
        this.talents?.show({ kind: "preview", treeId: tree.id, heroName: hero.displayName });
      });

      if (unlocked) {
        const skins = ownedSkins(heroId, unlocks);
        if (skins.length > 1) {
          const skinLabel = kit.label(x, centerY + 150, `Skin: ${HERO_PROFILES[skin]?.displayName ?? skin}  ⟳`, "11px", NEON.text.gold).setInteractive({ useHandCursor: true });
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
          kit.label(x, centerY + 168, `Exclusive ${exclusive.name}: ${requirementLabel(exclusive) ?? ""} (${progress}/${exclusive.requirement.count})`, "9px", HUD_LABEL_COLOR);
        }
        card.on("pointerdown", () => this.choose(heroId));
      } else {
        const unlock = getUnlock(`hero:${heroId}`);
        const cost = unlock?.cost ?? 0;
        kit.label(x, centerY + 150, `Locked · unlock for ${cost} souls`, "12px", MENU_SCREEN_STYLE.soulsColor);
        card.on("pointerdown", () => void this.unlockHero(heroId));
      }
      card.on("pointerover", () => drawCard(true));
      card.on("pointerout", () => drawCard(false));
    });

    kit.message(this.notice);
    kit.back(() => {
      getAudioManager(this)?.playSfx("menuCancel");
      this.scene.start("MenuScene");
    });
  }

  private showNotice(text: string): void {
    this.notice = text;
    this.render();
  }

  /** Tier and gear for the next standard run; each label cycles on click. */
  private renderLoadout(kit: MenuScreenKit, centerX: number, y: number): void {
    const meta = MetaState.get();
    const tier = meta.getSelectedTier();
    const maxTier = meta.getMaxTier();
    kit.panel(centerX, y + 8, LOADOUT_SPACING * 3 - 20, 58);
    if (maxTier > 1) {
      this.cycler(kit, centerX - LOADOUT_SPACING, y, `Tier ${tier} of ${maxTier}  ⟳`, HUD_ACCENT_COLOR, () => meta.selectTier((tier % maxTier) + 1));
    } else {
      kit.label(centerX - LOADOUT_SPACING, y, "Tier 1", "13px", HUD_ACCENT_COLOR);
    }
    const hint = maxTier >= TIER_COUNT ? "Highest tier unlocked" : `Win a run on tier ${maxTier} to unlock tier ${maxTier + 1}`;
    kit.label(centerX - LOADOUT_SPACING, y + 18, hint, "9px", HUD_LABEL_COLOR);
    this.renderSlot(kit, "weapon", "Weapon", centerX, y);
    this.renderSlot(kit, "relic", "Relic", centerX + LOADOUT_SPACING, y);
  }

  private renderSlot(kit: MenuScreenKit, slot: ItemSlot, title: string, x: number, y: number): void {
    const meta = MetaState.get();
    const owned = [...meta.getItems()].filter((item) => item.slot === slot).sort((first, second) => second.itemLevel - first.itemLevel);
    const equipped = meta.getEquippedItem(slot);
    if (owned.length === 0) {
      kit.label(x, y, `${title}: none yet`, "13px", HUD_LABEL_COLOR);
      kit.label(x, y + 18, "Bosses drop loot on standard runs", "9px", HUD_LABEL_COLOR);
      return;
    }
    const options: Array<ItemInstance | null> = [null, ...owned];
    const label = equipped === null ? `${title}: none` : `${title}: ${itemName(equipped)} (ilvl ${equipped.itemLevel})`;
    const color = equipped === null ? HUD_VALUE_COLOR : LOOT_STYLE.rarityTextColors[equipped.rarity];
    this.cycler(kit, x, y, `${label}  ⟳`, color, () => {
      const index = options.findIndex((option) => option?.id === equipped?.id);
      const next = options[(index + 1) % options.length] ?? null;
      meta.equip(slot, next?.id ?? null);
    });
    if (equipped !== null) {
      kit.add(
        this.add
          .text(x, y + 18, describeItem(equipped).join(" · "), {
            fontSize: "9px",
            color: HUD_LABEL_COLOR,
            fontFamily: HUD_FONT_FAMILY,
            align: "center",
            wordWrap: { width: LOADOUT_SPACING - 30 },
          })
          .setOrigin(0.5, 0)
      );
    }
  }

  private cycler(kit: MenuScreenKit, x: number, y: number, text: string, color: string, onCycle: () => void): void {
    const label = kit.label(x, y, text, "13px", color).setInteractive({ useHandCursor: true });
    label.on("pointerover", () => label.setShadow(0, 0, color, 10, true, true));
    label.on("pointerout", () => label.setShadow(0, 0, color, 0, true, true));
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
      this.showNotice(`Need ${unlock.cost} souls. Earn souls by clearing rooms, floors and bosses.`);
      return;
    }
    try {
      const profile = await getPlatform().purchaseUnlock(unlock.id);
      if (profile === null) {
        this.showNotice("Sign-in required to unlock heroes.");
        return;
      }
      MetaState.get().applyServerProfile(profile);
      getAudioManager(this)?.playSfx("unlock");
      this.render();
    } catch (error) {
      console.warn("Unlock failed", error);
      this.showNotice("Could not unlock right now.");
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
