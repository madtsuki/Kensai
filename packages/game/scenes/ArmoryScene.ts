import * as Phaser from "phaser";
import { getAudioManager } from "../services/AudioManager";
import type { Profile, RunMode } from "../services/ApiService";
import { getPlatform } from "../platform";
import { MetaState } from "../state/MetaState";
import { RunState } from "../state/RunState";
import { EventBus } from "../EventBus";
import { bankedRunItems, isBankedItemId, runEquipRequest } from "../shared/loot/runGear";
import { reportError } from "../services/errorReporting";
import { ARMORY_STYLE, HUD_ACCENT_COLOR, HUD_FONT_FAMILY, HUD_LABEL_COLOR, HUD_VALUE_COLOR, LOOT_STYLE, MENU_SCREEN_STYLE, NEON } from "../config/ui";
import { BALANCE } from "../content/balance";
import { HERO_PROFILES, heroFacesetKey, PLAYER_CHARACTER_ID, V1_HERO_IDS } from "../content/heroes";
import { isHeroUnlocked } from "../shared/meta";
import { itemIconKey, ITEM_SLOT_LABELS, type ItemSlot } from "../shared/loot/catalog";
import { itemLore } from "../shared/loot/dropTable";
import { claimedText, codexEntries, findText, type CodexResponse } from "../shared/loot/codex";
import { compareItems, describeItem, describeLoadout, isItemSlot, itemEffectLine, itemName, loadoutItems, salvageValue, type ItemInstance } from "../shared/loot/items";
import { MenuScreenKit } from "../ui/MenuScreenKit";
import { isTouchDevice } from "../input/touch";
import { drawPanel } from "../ui/neon";
import { uiSize } from "../ui/phoneLayout";
import {
  equippedItems,
  filterCounts,
  heldMythicLines,
  fitsSlot,
  INVENTORY_FILTER_LABELS,
  INVENTORY_FILTERS,
  INVENTORY_SORT_LABELS,
  INVENTORY_SORTS,
  inventoryView,
  paginate,
  paperDoll,
  shopEntries,
  type ArmoryTab,
  type InventoryFilter,
  type InventorySort,
} from "../ui/armoryModel";

const SHOP_PAGE_SIZE = 8;
const STYLE = ARMORY_STYLE;
const GRID_PAGE_SIZE = STYLE.grid.columns * STYLE.grid.rows;
const GRID_WIDTH = STYLE.grid.columns * (STYLE.grid.cell + STYLE.grid.gap) - STYLE.grid.gap;
const GRID_CENTER_X = STYLE.grid.left + GRID_WIDTH / 2;
const DOLL_CENTER_X = STYLE.doll.left + STYLE.doll.width / 2;

/** Paper-doll position of each slot: column (-1 left, 1 right) and row. */
const SLOT_POSITIONS: Readonly<Record<ItemSlot, { readonly column: -1 | 1; readonly row: number }>> = {
  helmet: { column: -1, row: 0 },
  chest: { column: -1, row: 1 },
  gloves: { column: -1, row: 2 },
  weapon: { column: 1, row: 0 },
  boots: { column: 1, row: 1 },
  relic: { column: 1, row: 2 },
};

const TABS: ReadonlyArray<{ readonly id: ArmoryTab; readonly label: string }> = [
  { id: "inventory", label: "Inventory" },
  { id: "shop", label: "Unlocks" },
  { id: "codex", label: "Codex" },
];

/** Opened from the pause menu: no unlock shop mid-run. */
const RUN_TABS = TABS.filter((tab) => tab.id !== "shop");

const CODEX_PAGE_SIZE = 5;
/** Holders listed per Mythic row before "+N more". */
const CODEX_HOLDERS_SHOWN = 4;

type DragArgs = [Phaser.Input.Pointer, Phaser.GameObjects.GameObject];
type DragMoveArgs = [Phaser.Input.Pointer, Phaser.GameObjects.GameObject, number, number];
type DropArgs = [Phaser.Input.Pointer, Phaser.GameObjects.GameObject, Phaser.GameObjects.GameObject];

/** Where a dragged item came from or was dropped: a paper-doll slot or the bag. */
type DragPlace = ItemSlot | "bag";

/** The bag's dropdowns. */
type ListMenu = "filter" | "sort";

type LoadState = { readonly status: "loading" } | { readonly status: "offline" } | { readonly status: "error" } | { readonly status: "ready"; readonly profile: Profile };

export interface ArmoryData {
  readonly tab?: ArmoryTab;
  /** Back returns here instead of the main menu (hero select's "Change gear"). */
  readonly returnTo?: { readonly scene: "HeroSelectScene"; readonly mode: RunMode };
  /**
   * Opened from the pause menu, over the paused run: equipping changes the
   * run's gear now (owned items and drops of floors the run banked), and Back
   * closes the Armory and shows the pause menu again.
   */
  readonly inRun?: boolean;
}

function isDragPlace(value: unknown): value is DragPlace {
  return value === "bag" || (typeof value === "string" && isItemSlot(value));
}

/** "Hero" or "Hero, Shadow Ninja": display names of heroes. */
function heroNames(heroIds: readonly string[]): string {
  return heroIds.map((heroId) => HERO_PROFILES[heroId]?.displayName ?? heroId).join(", ");
}

function slotCenter(slot: ItemSlot): { readonly x: number; readonly y: number } {
  const position = SLOT_POSITIONS[slot];
  return { x: DOLL_CENTER_X + position.column * STYLE.slotColumnOffset, y: STYLE.slotRowsTop + position.row * STYLE.slotRowSpacing };
}

function cellCenter(index: number): { readonly x: number; readonly y: number } {
  const column = index % STYLE.grid.columns;
  const row = Math.floor(index / STYLE.grid.columns);
  const step = STYLE.grid.cell + STYLE.grid.gap;
  return { x: STYLE.grid.left + column * step + STYLE.grid.cell / 2, y: STYLE.grid.top + row * step + STYLE.grid.cell / 2 };
}

/**
 * The profile page's inventory and unlock shop, in the game. The inventory is a
 * paper doll: equipped items sit in their slots around the hero, the rest fill
 * the bag grid. Drag an item onto its slot to equip it, drag it back to the bag
 * to take it off; a click selects it for details, a double click equips it.
 * Medals and exclusives live in Records.
 */
export class ArmoryScene extends Phaser.Scene {
  private kit: MenuScreenKit | null = null;
  private state: LoadState = { status: "loading" };
  private tab: ArmoryTab = "inventory";
  private returnTo: ArmoryData["returnTo"] = undefined;
  private inRun = false;
  private filter: InventoryFilter = "all";
  private sort: InventorySort = "slot";
  private page = 0;
  private selectedId: string | null = null;
  private confirmingSalvage: string | null = null;
  private busy = false;
  private notice = "";
  /** Mythic supply and finds for the Codex tab: loaded on first view, null when offline. */
  private codex: CodexResponse | "loading" | null | undefined = undefined;
  /** Slot frames, redrawn to light up valid targets while dragging. */
  private slotFrames = new Map<ItemSlot, Phaser.GameObjects.Graphics>();
  private dragMoved = false;
  /** A drop waits for dragend, so the dragged object isn't destroyed mid-event. */
  private pendingDrop: { readonly itemId: string; readonly from: DragPlace; readonly to: DragPlace } | null = null;
  private lastClick: { readonly itemId: string; readonly time: number } | null = null;
  private openMenu: ListMenu | null = null;
  private compareCard: Phaser.GameObjects.Container | null = null;

  constructor() {
    super({ key: "ArmoryScene" });
  }

  init(data: ArmoryData) {
    this.tab = data.tab ?? "inventory";
    this.returnTo = data.returnTo;
    this.inRun = data.inRun === true;
    this.filter = "all";
    this.sort = "slot";
    this.page = 0;
    this.selectedId = null;
    this.confirmingSalvage = null;
    this.busy = false;
    this.notice = "";
    this.pendingDrop = null;
    this.lastClick = null;
    this.openMenu = null;
    this.compareCard = null;
    this.state = { status: "loading" };
  }

  create() {
    this.kit = new MenuScreenKit(this);
    this.input.dragDistanceThreshold = STYLE.dragThreshold;
    this.input.on(Phaser.Input.Events.DRAG_START, this.onDragStart, this);
    this.input.on(Phaser.Input.Events.DRAG, this.onDrag, this);
    this.input.on(Phaser.Input.Events.DROP, this.onDrop, this);
    this.input.on(Phaser.Input.Events.DRAG_END, this.onDragEnd, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.off(Phaser.Input.Events.DRAG_START, this.onDragStart, this);
      this.input.off(Phaser.Input.Events.DRAG, this.onDrag, this);
      this.input.off(Phaser.Input.Events.DROP, this.onDrop, this);
      this.input.off(Phaser.Input.Events.DRAG_END, this.onDragEnd, this);
      this.slotFrames.clear();
      this.kit?.clear();
      this.kit = null;
    });
    this.render();
    void this.loadProfile();
  }

  update(time: number, delta: number): void {
    this.kit?.update(time, delta);
  }

  private async loadProfile(): Promise<void> {
    try {
      const profile = await getPlatform().getProfile();
      if (profile === null) {
        this.state = { status: "offline" };
      } else {
        MetaState.get().applyServerProfile(profile);
        this.state = { status: "ready", profile };
      }
    } catch (error) {
      reportError(error);
      this.state = { status: "error" };
    }
    this.render();
  }

  private render(): void {
    const kit = this.kit;
    if (kit === null) return;
    kit.clear();
    this.hideCompare();
    this.slotFrames.clear();
    const meta = MetaState.get();
    const profile = this.state.status === "ready" ? this.state.profile : null;
    kit.title("Armory", `${profile?.souls ?? meta.getSouls()} souls`, this.inRun ? "武器庫  ·  CHANGE GEAR MID-RUN" : "武器庫  ·  GEAR AND UNLOCKS");
    kit.tabs(this.inRun ? RUN_TABS : TABS, this.tab, (tab) => {
      this.tab = tab;
      this.openMenu = null;
      this.page = 0;
      this.confirmingSalvage = null;
      this.notice = "";
      this.render();
    });
    kit.back(() => {
      getAudioManager(this)?.playSfx("menuCancel");
      if (this.inRun) {
        this.scene.stop();
        EventBus.emit("armory-closed");
      } else if (this.returnTo === undefined) this.scene.start("MenuScene");
      else this.scene.start(this.returnTo.scene, { mode: this.returnTo.mode });
    });

    // The codex is the catalog itself: it shows offline too, with supply once the server answers.
    if (this.tab === "codex") {
      this.renderCodex(kit);
      return;
    }

    switch (this.state.status) {
      case "loading":
        kit.label(kit.centerX, 360, "Loading...", "14px");
        return;
      case "offline":
        kit.label(kit.centerX, 340, "The Armory needs the Kensai server.", "16px", HUD_VALUE_COLOR);
        kit.label(kit.centerX, 372, "Loot and unlocks are saved to your account online.", "12px");
        return;
      case "error":
        kit.label(kit.centerX, 360, "Could not load your profile. Try again later.", "14px", MENU_SCREEN_STYLE.errorColor);
        return;
      case "ready":
        break;
      default: {
        const exhaustiveCheck: never = this.state;
        throw new Error(`Unhandled armory state: ${JSON.stringify(exhaustiveCheck)}`);
      }
    }

    const readyProfile = this.state.profile;
    switch (this.tab) {
      case "inventory":
        this.renderInventory(kit, readyProfile);
        break;
      case "shop":
        this.renderShop(kit, readyProfile);
        break;
      default: {
        const exhaustiveCheck: never = this.tab;
        throw new Error(`Unhandled armory tab: ${String(exhaustiveCheck)}`);
      }
    }
    kit.message(this.notice, this.notice.startsWith("+") ? HUD_ACCENT_COLOR : MENU_SCREEN_STYLE.errorColor);
  }

  private renderInventory(kit: MenuScreenKit, profile: Profile): void {
    const equipped = this.equippedIds();
    const items = this.inventoryItems(profile);
    this.renderDoll(kit, items, equipped);

    const equippedIds = new Set(Object.values(equipped).filter((id) => id !== null));
    const bag = items.filter((item) => !equippedIds.has(item.id));
    const banked = items.filter((item) => isBankedItemId(item.id)).length;
    const header = this.inRun
      ? `${profile.items.length} owned + ${banked} banked this run · changes apply now`
      : `${profile.items.length}/${BALANCE.loot.inventoryCap} items · tier ${profile.maxTier} unlocked`;
    kit.text(STYLE.grid.left, STYLE.headerY, header, "12px", HUD_LABEL_COLOR);

    // The whole bag area takes items dragged off the doll.
    const gridHeight = STYLE.grid.rows * (STYLE.grid.cell + STYLE.grid.gap) - STYLE.grid.gap;
    const bagZone = kit.add(this.add.zone(GRID_CENTER_X, STYLE.grid.top + gridHeight / 2, GRID_WIDTH + 16, gridHeight + 16).setRectangleDropZone(GRID_WIDTH + 16, gridHeight + 16));
    bagZone.setData("place", "bag");

    const view = paginate(inventoryView(bag, this.filter, this.sort), this.page, GRID_PAGE_SIZE);
    for (let index = 0; index < GRID_PAGE_SIZE; index += 1) {
      const center = cellCenter(index);
      const item = view.items[index];
      const selected = item !== undefined && item.id === this.selectedId;
      kit.panel(center.x, center.y, STYLE.grid.cell, STYLE.grid.cell, item === undefined ? undefined : LOOT_STYLE.rarityColors[item.rarity], selected);
      if (item !== undefined) {
        this.addItemIcon(kit, item, center.x, center.y, STYLE.cellIconSize, "bag");
        if (this.otherWearers(item.id).length > 0) {
          const corner = STYLE.grid.cell / 2 - STYLE.wornElsewhere.inset;
          kit.label(center.x + corner, center.y - corner, "●", "9px", STYLE.wornElsewhere.color);
        }
      }
    }
    if (bag.length === 0) {
      const noLoot = this.inRun ? "No loot yet. Clear this floor's boss to bank its drops." : "No loot yet. Clear a floor's boss on a standard run.";
      const message = items.length === 0 ? noLoot : "Everything you own is equipped.";
      kit.label(GRID_CENTER_X, STYLE.grid.top + gridHeight / 2, message, "13px", HUD_VALUE_COLOR);
    }
    kit.pager(view.page, view.pageCount, (page) => {
      this.page = page;
      this.confirmingSalvage = null;
      this.render();
    });
    this.renderDetail(kit, items, equipped);
    this.renderListMenus(kit, bag);
  }

  /** Filter and sort dropdowns over the bag; drawn last so an open list sits on top. */
  private renderListMenus(kit: MenuScreenKit, bag: readonly ItemInstance[]): void {
    const counts = filterCounts(bag);
    const half = STYLE.dropdownWidth / 2;
    const toggle = (menu: ListMenu) => () => {
      this.openMenu = this.openMenu === menu ? null : menu;
      this.render();
    };
    const menus = [
      () =>
        kit.dropdown({
          x: STYLE.grid.left + half,
          y: STYLE.filtersY,
          width: STYLE.dropdownWidth,
          caption: "SHOW",
          choices: INVENTORY_FILTERS.map((filter) => ({ id: filter, label: `${INVENTORY_FILTER_LABELS[filter].toUpperCase()} (${counts[filter]})` })),
          current: this.filter,
          open: this.openMenu === "filter",
          onToggle: toggle("filter"),
          onSelect: (filter) => {
            this.filter = filter;
            this.page = 0;
            this.openMenu = null;
            this.render();
          },
        }),
      () =>
        kit.dropdown({
          x: STYLE.grid.left + GRID_WIDTH - half,
          y: STYLE.filtersY,
          width: STYLE.dropdownWidth,
          caption: "SORT",
          choices: INVENTORY_SORTS.map((sort) => ({ id: sort, label: INVENTORY_SORT_LABELS[sort].toUpperCase() })),
          current: this.sort,
          open: this.openMenu === "sort",
          onToggle: toggle("sort"),
          onSelect: (sort) => {
            this.sort = sort;
            this.page = 0;
            this.openMenu = null;
            this.render();
          },
        }),
    ];
    // The open one last: its list and click blocker go over the other button.
    if (this.openMenu === "filter") menus.reverse();
    for (const draw of menus) draw();
  }

  /** Owned items; in a run also the drops of its banked floors and whatever it wears. */
  private inventoryItems(profile: Profile): ItemInstance[] {
    if (!this.inRun) return profile.items;
    const runState = RunState.get();
    const items = [...profile.items, ...bankedRunItems(runState.getBankedFloors())];
    const known = new Set(items.map((item) => item.id));
    return [...items, ...loadoutItems(runState.loadout).filter((item) => !known.has(item.id))];
  }

  /** Playable heroes the player has unlocked: the ones whose gear the Armory can set. */
  private unlockedHeroes(): string[] {
    const unlocks = MetaState.get().getUnlocks();
    return V1_HERO_IDS.filter((heroId) => isHeroUnlocked(heroId, unlocks));
  }

  /** Whose gear the doll shows: the run's hero in a run, else the selected hero (when it's unlocked). */
  private heroId(): string {
    if (this.inRun) return RunState.get().hero.id;
    const selected = MetaState.get().getSelectedHeroId() ?? PLAYER_CHARACTER_ID;
    const heroes = this.unlockedHeroes();
    return heroes.includes(selected) ? selected : (heroes[0] ?? PLAYER_CHARACTER_ID);
  }

  /** Step through the unlocked heroes; the one shown becomes the selected hero, as in hero select. */
  private switchHero(step: number): void {
    const heroes = this.unlockedHeroes();
    const index = heroes.indexOf(this.heroId());
    const next = heroes[(index + step + heroes.length) % heroes.length];
    if (next === undefined) return;
    MetaState.get().selectHero(next);
    this.selectedId = null;
    this.confirmingSalvage = null;
    this.notice = "";
    getAudioManager(this)?.playSfx("menuAccept");
    this.render();
  }

  /** Other heroes (outside a run) that have an item in their loadout. */
  private otherWearers(itemId: string): string[] {
    if (this.inRun) return [];
    const current = this.heroId();
    return MetaState.get()
      .heroesWearing(itemId)
      .filter((heroId) => heroId !== current);
  }

  /** Item id per slot: the run's gear in a run, else the shown hero's gear for its next run. */
  private equippedIds(): Readonly<Record<ItemSlot, string | null>> {
    if (!this.inRun) return MetaState.get().getEquipped(this.heroId());
    const loadout = RunState.get().loadout;
    return {
      weapon: loadout.weapon?.id ?? null,
      helmet: loadout.helmet?.id ?? null,
      chest: loadout.chest?.id ?? null,
      gloves: loadout.gloves?.id ?? null,
      boots: loadout.boots?.id ?? null,
      relic: loadout.relic?.id ?? null,
    };
  }

  /** Why gear can't change in this run, or null when it can. */
  private runGearBlocked(): string | null {
    if (!this.inRun) return null;
    const runState = RunState.get();
    if (runState.mode === "daily") return "Daily runs use no gear.";
    if (runState.runId === null) return "Changing gear mid-run needs a ranked run.";
    return null;
  }

  /** Put an item in a slot (or empty it): for the next run from the menu, right now in a run. */
  private setSlot(slot: ItemSlot, item: ItemInstance | null): void {
    this.notice = "";
    this.confirmingSalvage = null;
    if (!this.inRun) {
      MetaState.get().equip(this.heroId(), slot, item?.id ?? null);
      getAudioManager(this)?.playSfx(item === null ? "menuCancel" : "menuAccept");
      this.render();
      return;
    }
    void this.equipInRun(slot, item);
  }

  /** The server checks the item (owned, or a drop of a banked floor) before the run wears it. */
  private async equipInRun(slot: ItemSlot, item: ItemInstance | null): Promise<void> {
    const blocked = this.runGearBlocked();
    const runId = RunState.get().runId;
    if (blocked !== null || runId === null) {
      this.notice = blocked ?? "";
      this.render();
      return;
    }
    if (this.busy) return;
    this.busy = true;
    this.render();
    try {
      const loadout = await getPlatform().equipRunItem(runId, runEquipRequest(slot, item));
      if (loadout === null) {
        this.notice = "Changing gear needs the Kensai server.";
      } else {
        RunState.get().setLoadout(loadout);
        getAudioManager(this)?.playSfx(item === null ? "menuCancel" : "menuAccept");
      }
    } catch (error) {
      reportError(error);
      this.notice = "Could not change gear. Try again.";
    }
    this.busy = false;
    this.render();
  }

  private renderDoll(kit: MenuScreenKit, items: readonly ItemInstance[], equipped: Readonly<Record<ItemSlot, string | null>>): void {
    const doll = STYLE.doll;
    kit.panel(DOLL_CENTER_X, doll.top + doll.height / 2, doll.width, doll.height, NEON.purple);
    const meta = MetaState.get();
    const heroId = this.heroId();
    const heroName = HERO_PROFILES[heroId]?.displayName ?? heroId;
    kit.heading(DOLL_CENTER_X, STYLE.headerY, this.inRun ? `Equipped · ${heroName}` : `${heroName}'s gear`);
    // Each hero keeps its own gear; outside a run the arrows switch (and select) the hero.
    if (!this.inRun && this.unlockedHeroes().length > 1) {
      const arrow = STYLE.heroSwitch;
      kit.button(DOLL_CENTER_X - arrow.offset, STYLE.headerY, arrow.width, "<", !this.busy, () => this.switchHero(-1));
      kit.button(DOLL_CENTER_X + arrow.offset, STYLE.headerY, arrow.width, ">", !this.busy, () => this.switchHero(1));
    }
    kit.add(this.add.image(DOLL_CENTER_X, STYLE.slotRowsTop + STYLE.slotRowSpacing, heroFacesetKey(meta.getSkin(heroId))).setScale(STYLE.portraitScale));

    for (const entry of paperDoll(items, equipped)) {
      const center = slotCenter(entry.slot);
      const frame = kit.panel(center.x, center.y, STYLE.slotSize, STYLE.slotSize, entry.item === null ? undefined : LOOT_STYLE.rarityColors[entry.item.rarity], entry.item?.id === this.selectedId);
      this.slotFrames.set(entry.slot, frame);
      const zone = kit.add(this.add.zone(center.x, center.y, STYLE.slotSize, STYLE.slotSize).setRectangleDropZone(STYLE.slotSize, STYLE.slotSize));
      zone.setData("place", entry.slot);
      kit.label(center.x, center.y + STYLE.slotSize / 2 + 10, ITEM_SLOT_LABELS[entry.slot].toUpperCase(), "10px", NEON.text.label).setLetterSpacing(2);
      if (entry.item === null) {
        kit.label(center.x, center.y, "EMPTY", "9px", NEON.text.faint).setAlpha(STYLE.emptySlotAlpha + 0.4);
      } else {
        this.addItemIcon(kit, entry.item, center.x, center.y, STYLE.slotIconSize, entry.slot);
      }
    }

    const totals = describeLoadout(equippedItems(items, equipped));
    kit.label(DOLL_CENTER_X, STYLE.totalsTop, "GEAR TOTALS", "11px", NEON.text.label).setLetterSpacing(3);
    kit.add(
      this.add
        .text(DOLL_CENTER_X, STYLE.totalsTop + 16, totals.length === 0 ? "Nothing equipped. Drag items onto their slots." : totals.join("\n"), {
          fontSize: "11px",
          color: totals.length === 0 ? NEON.text.faint : NEON.text.body,
          fontFamily: HUD_FONT_FAMILY,
          align: "center",
          lineSpacing: 3,
          wordWrap: { width: STYLE.totalsWrap },
        })
        .setOrigin(0.5, 0)
    );
  }

  /**
   * A draggable item icon; `from` says where it sits (a doll slot or the bag).
   * It takes clicks over its whole cell, corners included, not just the icon.
   */
  private addItemIcon(kit: MenuScreenKit, item: ItemInstance, x: number, y: number, size: number, from: DragPlace): void {
    const icon = kit.add(this.add.image(x, y, itemIconKey(item.baseId)));
    const scale = size / Math.max(icon.width, icon.height, 1);
    icon.setScale(scale);
    // Hit areas are in the texture's own pixels: the cell's size divided by the icon's scale.
    const hitSize = (from === "bag" ? STYLE.grid.cell : STYLE.slotSize) / scale;
    icon.setInteractive({
      hitArea: new Phaser.Geom.Rectangle((icon.width - hitSize) / 2, (icon.height - hitSize) / 2, hitSize, hitSize),
      hitAreaCallback: Phaser.Geom.Rectangle.Contains,
      draggable: true,
      useHandCursor: true,
    });
    icon.setData("itemId", item.id);
    icon.setData("from", from);
    icon.on(Phaser.Input.Events.POINTER_DOWN, () => {
      this.dragMoved = false;
    });
    // Touch screens have no hover: a tap selects and the detail panel shows the item.
    if (!isTouchDevice()) {
      icon.on(Phaser.Input.Events.POINTER_OVER, () => {
        if (!this.input.activePointer.isDown) this.showCompare(item, x, y, from === "bag" ? STYLE.grid.cell : STYLE.slotSize);
      });
      icon.on(Phaser.Input.Events.POINTER_OUT, () => this.hideCompare());
    }
    // The pointer's own timestamp: the scene clock only moves once per frame, too coarse for double clicks.
    icon.on(Phaser.Input.Events.POINTER_UP, (pointer: Phaser.Input.Pointer) => {
      if (!this.dragMoved) this.clickItem(item, pointer.upTime);
    });
  }

  /**
   * Card beside a hovered item: its name, stats and lore, then what wearing it
   * changes against the item in its slot now (gains green, losses red).
   */
  private showCompare(item: ItemInstance, cellX: number, cellY: number, cellSize: number): void {
    this.hideCompare();
    if (this.state.status !== "ready") return;
    const style = STYLE.compare;
    const width = uiSize(style.width);
    const left = -width / 2 + style.padding;
    const wrap = width - style.padding * 2;
    const objects: Array<Phaser.GameObjects.Text | Phaser.GameObjects.Rectangle> = [];
    let y = 0;
    const addLine = (value: string, size: string, color: string): void => {
      const text = this.add.text(left, y, value, { fontFamily: HUD_FONT_FAMILY, fontSize: size, color, wordWrap: { width: wrap } }).setOrigin(0, 0);
      objects.push(text);
      y += text.height + style.lineGap;
    };
    const addDivider = (): void => {
      y += 4;
      objects.push(this.add.rectangle(0, y, wrap, 1, style.divider).setOrigin(0.5, 0));
      y += 6;
    };

    addLine(itemName(item), "13px", LOOT_STYLE.rarityTextColors[item.rarity]);
    addLine(`${ITEM_SLOT_LABELS[item.slot]}  ·  ilvl ${item.itemLevel}`, "10px", NEON.text.label);
    for (const line of describeItem(item)) addLine(line, "11px", NEON.text.body);
    for (const line of itemLore(item)) addLine(line, "10px", NEON.text.purple);
    const wearers = this.otherWearers(item.id);
    if (wearers.length > 0) addLine(`Also worn by ${heroNames(wearers)}`, "10px", STYLE.wornElsewhere.color);

    addDivider();
    const equippedId = this.equippedIds()[item.slot];
    const equipped = equippedId === null ? null : (this.inventoryItems(this.state.profile).find((candidate) => candidate.id === equippedId) ?? null);
    if (equipped?.id === item.id) {
      addLine("EQUIPPED", "10px", HUD_ACCENT_COLOR);
    } else {
      addLine(equipped === null ? `VS EMPTY ${ITEM_SLOT_LABELS[item.slot].toUpperCase()} SLOT` : `VS EQUIPPED: ${itemName(equipped)} · ilvl ${equipped.itemLevel}`, "10px", NEON.text.label);
      const changes = compareItems(item, equipped);
      for (const change of changes) addLine(change.line, "11px", change.better ? style.betterColor : style.worseColor);
      const lostEffect = equipped === null ? null : itemEffectLine(equipped);
      if (lostEffect !== null && lostEffect !== itemEffectLine(item)) addLine(`Loses: ${lostEffect}`, "11px", style.worseColor);
      if (changes.length === 0 && lostEffect === null) addLine("No stat change", "11px", NEON.text.faint);
    }

    const height = y - style.lineGap + style.padding * 2;
    for (const object of objects) {
      object.setY(object.y - height / 2 + style.padding);
    }
    const panel = drawPanel(this.add.graphics(), width, height, { accent: LOOT_STYLE.rarityColors[item.rarity], corners: true, topEdge: true, fillAlpha: 0.97 });
    // Right of the cell, or left of it when that would leave the screen; kept on screen vertically.
    const { width: screenWidth, height: screenHeight } = this.scale;
    const rightX = cellX + cellSize / 2 + style.offset + width / 2;
    const x = rightX + width / 2 <= screenWidth - 4 ? rightX : cellX - cellSize / 2 - style.offset - width / 2;
    const cardY = Math.min(Math.max(cellY, height / 2 + 4), screenHeight - height / 2 - 4);
    this.compareCard = this.add.container(Math.round(x), Math.round(cardY), [panel, ...objects]).setDepth(style.depth);
  }

  private hideCompare(): void {
    this.compareCard?.destroy();
    this.compareCard = null;
  }

  private clickItem(item: ItemInstance, time: number): void {
    const doubleClick = this.lastClick !== null && this.lastClick.itemId === item.id && time - this.lastClick.time <= STYLE.doubleClickMs;
    this.lastClick = doubleClick ? null : { itemId: item.id, time };
    this.selectedId = item.id;
    this.confirmingSalvage = null;
    if (doubleClick) {
      this.toggleEquip(item);
      return;
    }
    this.render();
  }

  private renderDetail(kit: MenuScreenKit, items: readonly ItemInstance[], equipped: Readonly<Record<ItemSlot, string | null>>): void {
    const { centerY, height } = STYLE.detail;
    const item = items.find((candidate) => candidate.id === this.selectedId) ?? null;
    kit.panel(GRID_CENTER_X, centerY, GRID_WIDTH, height, item === null ? undefined : LOOT_STYLE.rarityColors[item.rarity]);
    if (item === null) {
      const dragHelp = kit.label(GRID_CENTER_X, centerY - 8, "Drag an item onto its slot to equip it, or back to the bag to take it off.", "12px", HUD_LABEL_COLOR).setWordWrapWidth(GRID_WIDTH - 20);
      const hint = kit.label(GRID_CENTER_X, Math.max(centerY + 14, dragHelp.y + dragHelp.height / 2 + 12), isTouchDevice() ? "Tap an item for details · double-tap to equip" : "Click an item for details · double-click to equip", "11px", NEON.text.faint);
      const held = heldMythicLines(MetaState.get().getMythicsOnHold(), Date.now());
      if (held.length > 0) kit.label(GRID_CENTER_X, hint.y + hint.height / 2 + 12, `Mythic on hold: ${held.join("  ·  ")}`, "11px", LOOT_STYLE.rarityTextColors.mythic).setWordWrapWidth(GRID_WIDTH - 20);
      return;
    }
    const left = GRID_CENTER_X - GRID_WIDTH / 2 + 20;
    const top = centerY - height / 2;
    const icon = kit.add(this.add.image(left + 22, centerY, itemIconKey(item.baseId)));
    icon.setScale(STYLE.slotIconSize / Math.max(icon.width, icon.height, 1));
    kit.text(left + 56, top + 18, `${itemName(item)}  ·  ${ITEM_SLOT_LABELS[item.slot]}  ·  ilvl ${item.itemLevel}`, "14px", LOOT_STYLE.rarityTextColors[item.rarity]);
    kit.add(
      this.add
        .text(left + 56, top + 34, [...describeItem(item), ...itemLore(item)].join("\n"), { fontSize: "11px", color: NEON.text.body, fontFamily: HUD_FONT_FAMILY, lineSpacing: 2, wordWrap: { width: GRID_WIDTH - 260 } })
        .setOrigin(0, 0)
    );
    const isEquipped = equipped[item.slot] === item.id;
    const right = GRID_CENTER_X + GRID_WIDTH / 2 - 80;
    kit.button(right, centerY - 22, 140, isEquipped ? "UNEQUIP" : "EQUIP", !this.busy && this.runGearBlocked() === null, () => this.toggleEquip(item));
    // A banked drop is not owned yet: it is granted when the run is submitted.
    if (isBankedItemId(item.id)) {
      kit.label(right, centerY + 22, "BANKED · YOURS\nWHEN THE RUN ENDS", "10px", HUD_ACCENT_COLOR).setAlign("center");
      return;
    }
    // Salvage takes the item off every hero, so it waits until no hero wears it.
    const wearers = this.otherWearers(item.id);
    if (!isEquipped && wearers.length > 0) {
      kit.label(right, centerY + 22, `WORN BY\n${heroNames(wearers).toUpperCase()}`, "10px", STYLE.wornElsewhere.color).setAlign("center");
      return;
    }
    const confirming = this.confirmingSalvage === item.id;
    kit.button(right, centerY + 22, 140, confirming ? `CONFIRM +${salvageValue(item)}` : "SALVAGE", !isEquipped && !this.busy, () => void this.salvage(item));
  }

  private onDragStart(...args: DragArgs): void {
    const [, object] = args;
    if (!(object instanceof Phaser.GameObjects.Image)) return;
    const itemId: unknown = object.getData("itemId");
    const item = this.ownedItem(itemId);
    if (item === null) return;
    this.dragMoved = true;
    this.hideCompare();
    object.setDepth(STYLE.dragDepth);
    object.setScale((STYLE.slotIconSize / Math.max(object.width, object.height, 1)) * 1.1);
    // Light up the slot this item fits.
    for (const [slot, frame] of this.slotFrames) {
      if (fitsSlot(item, slot)) frame.lineStyle(2, STYLE.validSlotColor, 1).strokeRect(-STYLE.slotSize / 2 - 2, -STYLE.slotSize / 2 - 2, STYLE.slotSize + 4, STYLE.slotSize + 4);
    }
  }

  private onDrag(...args: DragMoveArgs): void {
    const [, object, dragX, dragY] = args;
    if (object instanceof Phaser.GameObjects.Image) object.setPosition(dragX, dragY);
  }

  private onDrop(...args: DropArgs): void {
    const [, object, zone] = args;
    const itemId: unknown = object.getData("itemId");
    const from: unknown = object.getData("from");
    const to: unknown = zone.getData("place");
    if (typeof itemId === "string" && isDragPlace(from) && isDragPlace(to)) this.pendingDrop = { itemId, from, to };
  }

  private onDragEnd(): void {
    const drop = this.pendingDrop;
    this.pendingDrop = null;
    // Re-render on the next tick: the dragged icon is still in Phaser's hands during this event.
    this.time.delayedCall(0, () => {
      if (drop !== null) this.applyDrop(drop.itemId, drop.from, drop.to);
      else this.render();
    });
  }

  private applyDrop(itemId: string, from: DragPlace, to: DragPlace): void {
    const item = this.ownedItem(itemId);
    if (item === null || from === to) {
      this.render();
      return;
    }
    this.selectedId = item.id;
    if (to === "bag") {
      this.setSlot(item.slot, null);
    } else if (fitsSlot(item, to)) {
      this.setSlot(to, item);
    } else {
      this.notice = `${itemName(item)} goes in the ${ITEM_SLOT_LABELS[item.slot].toLowerCase()} slot.`;
      this.confirmingSalvage = null;
      this.render();
    }
  }

  private ownedItem(itemId: unknown): ItemInstance | null {
    if (typeof itemId !== "string" || this.state.status !== "ready") return null;
    return this.inventoryItems(this.state.profile).find((item) => item.id === itemId) ?? null;
  }

  private toggleEquip(item: ItemInstance): void {
    const equipping = this.equippedIds()[item.slot] !== item.id;
    this.setSlot(item.slot, equipping ? item : null);
  }

  private async salvage(item: ItemInstance): Promise<void> {
    if (this.busy) return;
    if (this.confirmingSalvage !== item.id) {
      this.confirmingSalvage = item.id;
      this.render();
      return;
    }
    this.confirmingSalvage = null;
    this.busy = true;
    try {
      const result = await getPlatform().salvageItem(item.id);
      if (result === null) {
        this.notice = "Salvaging needs the Kensai server.";
      } else {
        MetaState.get().applyServerProfile(result.profile);
        this.state = { status: "ready", profile: result.profile };
        this.notice = `+${result.souls} souls`;
        this.selectedId = null;
        getAudioManager(this)?.playSfx("coin");
      }
    } catch (error) {
      reportError(error);
      this.notice = "Could not salvage that item.";
    }
    this.busy = false;
    this.render();
  }

  private renderShop(kit: MenuScreenKit, profile: Profile): void {
    kit.text(kit.rowLeft, MENU_SCREEN_STYLE.contentTop - 14, "Unlocks add no stat power; loot does, on standard runs only.", "12px", HUD_LABEL_COLOR);
    const view = paginate(shopEntries(profile), this.page, SHOP_PAGE_SIZE);
    view.items.forEach((entry, index) => {
      const y = kit.row(index);
      kit.text(kit.rowLeft + 20, y - 9, entry.unlock.name, "14px", HUD_VALUE_COLOR);
      kit.text(kit.rowLeft + 20, y + 11, entry.unlock.description, "11px", HUD_LABEL_COLOR);
      if (entry.status === "owned") {
        kit.label(kit.rowRight - 90, y, "Owned", "13px", HUD_ACCENT_COLOR);
      } else {
        kit.button(kit.rowRight - 90, y, 150, `${entry.unlock.cost} SOULS`, entry.status === "affordable" && !this.busy, () => void this.purchase(entry.unlock.id));
      }
    });
    kit.pager(view.page, view.pageCount, (page) => {
      this.page = page;
      this.render();
    });
  }

  /** Every named item, where it drops; for Mythics the copies claimed and who holds them, and the latest find. */
  private renderCodex(kit: MenuScreenKit): void {
    if (this.codex === undefined) {
      this.codex = "loading";
      void getPlatform()
        .getCodex()
        .then((codex) => {
          this.codex = codex;
          if (this.tab === "codex") this.render();
        });
    }
    const codex = this.codex === "loading" || this.codex === undefined ? null : this.codex;
    const latest = codex?.feed[0];
    const header =
      this.codex === "loading" ? "Loading Mythic supply..." : latest !== undefined ? `Latest: ${findText(latest)}` : codex === null ? "Mythic supply needs the Kensai server." : "No Mythic found yet. Be the first.";
    kit.text(kit.rowLeft, MENU_SCREEN_STYLE.contentTop - 14, header, "12px", latest !== undefined ? LOOT_STYLE.rarityTextColors.mythic : HUD_LABEL_COLOR);
    const view = paginate(codexEntries(), this.page, CODEX_PAGE_SIZE);
    view.items.forEach((entry, index) => {
      const color = LOOT_STYLE.rarityTextColors[entry.rarity];
      const y = kit.row(index, LOOT_STYLE.rarityColors[entry.rarity]);
      kit.text(kit.rowLeft + 20, y - 15, `${entry.name}  ·  ${ITEM_SLOT_LABELS[entry.slot]}${entry.rarity === "mythic" ? "  ·  MYTHIC" : ""}`, "14px", color);
      kit.text(kit.rowLeft + 20, y + 1, `${entry.source}  ·  ${entry.lines[0] ?? ""}`, "11px", HUD_LABEL_COLOR);
      const supply = codex?.mythics.find((mythic) => mythic.id === entry.id);
      if (supply !== undefined) {
        const holders = supply.holders.slice(0, CODEX_HOLDERS_SHOWN).map((holder) => `#${holder.serial} ${holder.name}`);
        const more = supply.holders.length > CODEX_HOLDERS_SHOWN ? `  +${supply.holders.length - CODEX_HOLDERS_SHOWN} more` : "";
        kit.text(kit.rowLeft + 20, y + 15, `${claimedText(supply)}${holders.length > 0 ? `  ·  ${holders.join(", ")}${more}` : ""}`, "11px", color);
      } else if (entry.supply !== null) {
        kit.text(kit.rowLeft + 20, y + 15, `${entry.supply} copies ever`, "11px", color);
      } else {
        kit.text(kit.rowLeft + 20, y + 15, `"${entry.flavor}"`, "11px", NEON.text.purple);
      }
    });
    kit.pager(view.page, view.pageCount, (page) => {
      this.page = page;
      this.render();
    });
  }

  private async purchase(unlockId: string): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      const profile = await getPlatform().purchaseUnlock(unlockId);
      if (profile === null) {
        this.notice = "Unlocking needs the Kensai server.";
      } else {
        MetaState.get().applyServerProfile(profile);
        this.state = { status: "ready", profile };
        this.notice = "";
        getAudioManager(this)?.playSfx("unlock");
      }
    } catch (error) {
      reportError(error);
      this.notice = "Not enough souls, or already unlocked.";
    }
    this.busy = false;
    this.render();
  }
}
