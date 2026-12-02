import * as Phaser from "phaser";
import { startRun } from "./startRun";
import { getAudioManager } from "../services/AudioManager";
import type { RunMode } from "../services/ApiService";
import { getPlatform } from "../platform";
import { MetaState } from "../state/MetaState";
import { HERO_PROFILES, heroFacesetKey, PLAYER_CHARACTER_ID, V1_HERO_IDS } from "../content/heroes";
import { getTalentPath, getTalentTree, pathAbility } from "../content/talents";
import { ABILITIES } from "../content/abilities";
import { getUnlock, isHeroUnlocked, requirementLabel, UNLOCKS } from "../shared/meta";
import { medalCount } from "../shared/medals";
import { HUD_ACCENT_COLOR, HUD_FONT_FAMILY, HUD_LABEL_COLOR, LOOT_STYLE, MENU_SCREEN_STYLE, NEON } from "../config/ui";
import { itemIconKey, ITEM_SLOT_LABELS, ITEM_SLOTS } from "../shared/loot/catalog";
import { TIER_COUNT } from "../shared/loot/tiers";
import { MenuScreenKit } from "../ui/MenuScreenKit";
import { drawPanel } from "../ui/neon";
import { TalentTreeOverlay } from "../ui/TalentTreeOverlay";

export interface HeroSelectData {
  readonly mode: RunMode;
}

const CARD_WIDTH = 260;
const CARD_HEIGHT = 350;
/** Width of the tier and gear strip above the hero cards. */
const LOADOUT_WIDTH = 1060;
/** Equipped gear icons in that strip. */
const GEAR_ICON_BOX = 34;
const GEAR_ICON_SPACING = 42;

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
    // Daily runs are an equal start: no tiers, no gear.
    if (this.mode === "standard") this.renderLoadout(kit, centerX, 190);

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
      const description = kit.add(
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
      // Lines below the description move down when it wraps longer (phones enlarge text).
      const tierY = Math.max(centerY + 106, description.y + description.height + 12);
      const abilityY = tierY + 18;
      const talentsY = abilityY + 20;
      const footerY = Math.max(centerY + 162, talentsY + 22);
      const tree = getTalentTree(hero.talentTreeId ?? "ninja");
      // The spec: which of the tree's two paths this hero plays, and the ability it ends in.
      const spec = getTalentPath(tree, meta.getSpec(heroId)) ?? tree.paths[0];
      const ability = pathAbility(spec);
      if (unlocked) {
        this.cycler(kit, x, tierY, `Spec: ${spec.name}  ⟳`, NEON.text.pink, () => {
          const next = tree.paths[(tree.paths.indexOf(spec) + 1) % tree.paths.length] ?? spec;
          meta.selectSpec(heroId, next.id);
        });
      } else {
        kit.label(x, tierY, tree.name.toUpperCase(), "10px", NEON.text.label).setLetterSpacing(3);
      }
      if (ability !== undefined) kit.label(x, abilityY, `Ability: ${ABILITIES[ability].name}`, "10px", NEON.text.gold);
      // Sits on top of the card, so it is hit first; stop the card from also starting the run.
      const talentsLabel = kit.label(x, talentsY, "View talents  ›", "11px", HUD_ACCENT_COLOR).setInteractive({ useHandCursor: true });
      talentsLabel.on("pointerover", () => talentsLabel.setShadow(0, 0, HUD_ACCENT_COLOR, 10, true, true));
      talentsLabel.on("pointerout", () => talentsLabel.setShadow(0, 0, HUD_ACCENT_COLOR, 0, true, true));
      talentsLabel.on("pointerdown", (...args: PointerDownArgs) => {
        args[3].stopPropagation();
        getAudioManager(this)?.playSfx("menuAccept");
        this.talents?.show({ kind: "preview", treeId: tree.id, heroName: hero.displayName, spec: spec.id });
      });

      if (unlocked) {
        const skins = ownedSkins(heroId, unlocks);
        if (skins.length > 1) {
          const skinLabel = kit.label(x, footerY, `Skin: ${HERO_PROFILES[skin]?.displayName ?? skin}  ⟳`, "11px", NEON.text.gold).setInteractive({ useHandCursor: true });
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
          kit
            .label(x, footerY + (skins.length > 1 ? 20 : 0), `Exclusive ${exclusive.name}: ${requirementLabel(exclusive) ?? ""} (${progress}/${exclusive.requirement.count})`, "9px", HUD_LABEL_COLOR)
            .setWordWrapWidth(CARD_WIDTH - 20);
        }
        card.on("pointerdown", () => this.choose(heroId));
      } else {
        const unlock = getUnlock(`hero:${heroId}`);
        const cost = unlock?.cost ?? 0;
        kit.label(x, footerY, `Locked · unlock for ${cost} souls`, "12px", MENU_SCREEN_STYLE.soulsColor);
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

  /** Tier for the next standard run (cycles on click), the selected hero's gear at a glance and a way to the Armory. */
  private renderLoadout(kit: MenuScreenKit, centerX: number, y: number): void {
    const meta = MetaState.get();
    const heroId = meta.getSelectedHeroId() ?? PLAYER_CHARACTER_ID;
    const heroName = HERO_PROFILES[heroId]?.displayName ?? heroId;
    const tier = meta.getSelectedTier();
    const maxTier = meta.getMaxTier();
    kit.panel(centerX, y + 8, LOADOUT_WIDTH, 58);
    const tierX = centerX - LOADOUT_WIDTH / 2 + 150;
    if (maxTier > 1) {
      this.cycler(kit, tierX, y, `Tier ${tier} of ${maxTier}  ⟳`, HUD_ACCENT_COLOR, () => meta.selectTier((tier % maxTier) + 1));
    } else {
      kit.label(tierX, y, "Tier 1", "13px", HUD_ACCENT_COLOR);
    }
    const hint = maxTier >= TIER_COUNT ? "Highest tier unlocked" : `Win a run on tier ${maxTier} to unlock tier ${maxTier + 1}`;
    kit.label(tierX, y + 18, hint, "9px", HUD_LABEL_COLOR);

    const firstSlotX = centerX - ((ITEM_SLOTS.length - 1) * GEAR_ICON_SPACING) / 2;
    ITEM_SLOTS.forEach((slot, index) => {
      const x = firstSlotX + index * GEAR_ICON_SPACING;
      const item = meta.getEquippedItem(heroId, slot);
      kit.panel(x, y, GEAR_ICON_BOX, GEAR_ICON_BOX, item === null ? undefined : LOOT_STYLE.rarityColors[item.rarity]);
      if (item === null) {
        kit.label(x, y, ITEM_SLOT_LABELS[slot].charAt(0), "11px", NEON.text.faint);
      } else {
        const icon = kit.add(this.add.image(x, y, itemIconKey(item.baseId)));
        icon.setScale((GEAR_ICON_BOX - 8) / Math.max(icon.width, icon.height, 1));
      }
    });
    const equipped = ITEM_SLOTS.filter((slot) => meta.getEquippedItem(heroId, slot) !== null).length;
    kit.label(centerX, y + 28, `${heroName}: ${equipped}/${ITEM_SLOTS.length} slots equipped (each hero keeps its own gear)`, "9px", HUD_LABEL_COLOR);

    kit.button(centerX + LOADOUT_WIDTH / 2 - 120, y + 8, 200, "CHANGE GEAR", true, () => {
      getAudioManager(this)?.playSfx("menuAccept");
      this.scene.start("ArmoryScene", { tab: "inventory", returnTo: { scene: "HeroSelectScene", mode: this.mode } });
    });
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
