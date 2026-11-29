import * as Phaser from "phaser";
import { getAudioManager } from "../services/AudioManager";
import type { Profile } from "../services/ApiService";
import { getPlatform } from "../platform";
import { MetaState } from "../state/MetaState";
import { reportError } from "../services/errorReporting";
import { HUD_ACCENT_COLOR, HUD_LABEL_COLOR, HUD_VALUE_COLOR, LOOT_STYLE, MEDAL_TOAST_STYLE, MENU_SCREEN_STYLE } from "../config/ui";
import { BALANCE } from "../content/balance";
import { itemIconKey } from "../shared/loot/catalog";
import { describeItem, itemName, salvageValue, type ItemInstance } from "../shared/loot/items";
import { MenuScreenKit } from "../ui/MenuScreenKit";
import { medalIconKey } from "../content/medalIcons";
import {
  exclusiveEntries,
  INVENTORY_FILTERS,
  inventoryView,
  medalTotals,
  paginate,
  shopEntries,
  type ArmoryTab,
  type InventoryFilter,
} from "../ui/armoryModel";

const PAGE_SIZE = 8;
const ICON_SIZE = 28;
const MEDAL_COLUMNS = 4;

const TABS: ReadonlyArray<{ readonly id: ArmoryTab; readonly label: string }> = [
  { id: "inventory", label: "Inventory" },
  { id: "shop", label: "Unlocks" },
  { id: "medals", label: "Medals" },
];

const FILTER_LABELS: Readonly<Record<InventoryFilter, string>> = { all: "All", weapon: "Weapons", relic: "Relics" };

type LoadState = { readonly status: "loading" } | { readonly status: "offline" } | { readonly status: "error" } | { readonly status: "ready"; readonly profile: Profile };

export interface ArmoryData {
  readonly tab?: ArmoryTab;
}

/**
 * The profile page's inventory, unlock shop and medals, in the game: equip and
 * salvage loot, buy unlocks with souls, track medal-earned exclusives.
 */
export class ArmoryScene extends Phaser.Scene {
  private kit: MenuScreenKit | null = null;
  private state: LoadState = { status: "loading" };
  private tab: ArmoryTab = "inventory";
  private filter: InventoryFilter = "all";
  private page = 0;
  private confirmingSalvage: string | null = null;
  private busy = false;
  private notice = "";

  constructor() {
    super({ key: "ArmoryScene" });
  }

  init(data: ArmoryData) {
    this.tab = data.tab ?? "inventory";
    this.filter = "all";
    this.page = 0;
    this.confirmingSalvage = null;
    this.busy = false;
    this.notice = "";
    this.state = { status: "loading" };
  }

  create() {
    this.cameras.main.setBackgroundColor(MENU_SCREEN_STYLE.background);
    this.kit = new MenuScreenKit(this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.kit?.clear();
      this.kit = null;
    });
    this.render();
    void this.loadProfile();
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
    const meta = MetaState.get();
    const profile = this.state.status === "ready" ? this.state.profile : null;
    kit.title("Armory", `${profile?.souls ?? meta.getSouls()} souls`);
    kit.tabs(TABS, this.tab, (tab) => {
      this.tab = tab;
      this.page = 0;
      this.confirmingSalvage = null;
      this.notice = "";
      this.render();
    });
    kit.back(() => {
      getAudioManager(this)?.playSfx("menuCancel");
      this.scene.start("MenuScene");
    });

    switch (this.state.status) {
      case "loading":
        kit.label(kit.centerX, 360, "Loading...", "14px");
        return;
      case "offline":
        kit.label(kit.centerX, 340, "The Armory needs the Kensai server.", "16px", HUD_VALUE_COLOR);
        kit.label(kit.centerX, 372, "Loot, unlocks and medals are saved to your account online.", "12px");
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
      case "medals":
        this.renderMedals(kit, readyProfile);
        break;
      default: {
        const exhaustiveCheck: never = this.tab;
        throw new Error(`Unhandled armory tab: ${String(exhaustiveCheck)}`);
      }
    }
    kit.message(this.notice, this.notice.startsWith("+") ? HUD_ACCENT_COLOR : MENU_SCREEN_STYLE.errorColor);
  }

  private renderInventory(kit: MenuScreenKit, profile: Profile): void {
    const meta = MetaState.get();
    const equipped = meta.getEquipped();
    kit.text(kit.rowLeft, MENU_SCREEN_STYLE.contentTop - 14, `${profile.items.length}/${BALANCE.loot.inventoryCap} items · tier ${profile.maxTier} unlocked`, "12px", HUD_LABEL_COLOR);
    INVENTORY_FILTERS.forEach((filter, index) => {
      const selected = filter === this.filter;
      const label = kit.label(kit.rowRight - 260 + index * 100, MENU_SCREEN_STYLE.contentTop - 14, FILTER_LABELS[filter], "12px", selected ? HUD_ACCENT_COLOR : HUD_LABEL_COLOR);
      if (!selected) {
        kit.clickable(label, () => {
          this.filter = filter;
          this.page = 0;
          this.render();
        });
      }
    });

    const view = paginate(inventoryView(profile.items, this.filter), this.page, PAGE_SIZE);
    if (view.items.length === 0) {
      kit.label(kit.centerX, 340, "No loot yet. Clear a floor's boss on a standard run.", "14px");
      kit.label(kit.centerX, 368, "Daily runs are gear-free.", "12px");
    }
    view.items.forEach((item, index) => {
      const y = kit.row(index) + 4;
      const icon = kit.add(this.add.image(kit.rowLeft + 26, y, itemIconKey(item.baseId)));
      icon.setScale(ICON_SIZE / Math.max(icon.width, icon.height, 1));
      kit.text(kit.rowLeft + 52, y - 9, `${itemName(item)}  ilvl ${item.itemLevel}`, "14px", LOOT_STYLE.rarityTextColors[item.rarity]);
      kit.text(kit.rowLeft + 52, y + 11, describeItem(item).join(" · "), "11px", HUD_LABEL_COLOR);
      const isEquipped = equipped[item.slot] === item.id;
      kit.button(kit.rowRight - 250, y, 120, isEquipped ? "EQUIPPED" : "EQUIP", true, () => this.toggleEquip(item));
      const confirming = this.confirmingSalvage === item.id;
      kit.button(kit.rowRight - 90, y, 150, confirming ? `CONFIRM +${salvageValue(item)}` : "SALVAGE", !isEquipped && !this.busy, () => void this.salvage(item));
    });
    kit.pager(view.page, view.pageCount, (page) => {
      this.page = page;
      this.confirmingSalvage = null;
      this.render();
    });
  }

  private toggleEquip(item: ItemInstance): void {
    const meta = MetaState.get();
    meta.equip(item.slot, meta.getEquipped()[item.slot] === item.id ? null : item.id);
    getAudioManager(this)?.playSfx("menuAccept");
    this.confirmingSalvage = null;
    this.render();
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
    const view = paginate(shopEntries(profile), this.page, PAGE_SIZE);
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

  private renderMedals(kit: MenuScreenKit, profile: Profile): void {
    kit.text(kit.rowLeft, MENU_SCREEN_STYLE.contentTop - 14, "Earned in runs. Rare medals unlock exclusive skins that can't be bought.", "12px", HUD_LABEL_COLOR);
    const cellWidth = MENU_SCREEN_STYLE.rowWidth / MEDAL_COLUMNS;
    const totals = medalTotals(profile);
    totals.forEach((medal, index) => {
      const column = index % MEDAL_COLUMNS;
      const line = Math.floor(index / MEDAL_COLUMNS);
      const x = kit.rowLeft + column * cellWidth + cellWidth / 2;
      const y = MENU_SCREEN_STYLE.contentTop + 20 + line * 52;
      kit.add(this.add.rectangle(x, y, cellWidth - 10, 44, MENU_SCREEN_STYLE.rowFill, 1).setStrokeStyle(1, MENU_SCREEN_STYLE.rowStroke));
      kit.add(this.add.image(x - cellWidth / 2 + 24, y, medalIconKey(medal.id)).setScale(1.25).setAlpha(medal.count > 0 ? 1 : 0.35));
      kit.label(x + 10, y - 9, medal.name, "11px", MEDAL_TOAST_STYLE.rarityTextColors[medal.rarity]);
      kit.label(x + 10, y + 10, String(medal.count), "16px", HUD_VALUE_COLOR);
    });

    const medalRows = Math.ceil(totals.length / MEDAL_COLUMNS);
    const exclusivesTop = MENU_SCREEN_STYLE.contentTop + 20 + medalRows * 52 + 10;
    kit.text(kit.rowLeft, exclusivesTop, "Exclusives", "13px", MENU_SCREEN_STYLE.warningColor);
    exclusiveEntries(profile).forEach((entry, index) => {
      const y = exclusivesTop + 40 + index * 50;
      kit.add(this.add.rectangle(kit.centerX, y, MENU_SCREEN_STYLE.rowWidth, 44, MENU_SCREEN_STYLE.rowFill, 1).setStrokeStyle(1, MENU_SCREEN_STYLE.rowStroke));
      kit.text(kit.rowLeft + 20, y - 8, entry.unlock.name, "14px", HUD_VALUE_COLOR);
      kit.text(kit.rowLeft + 20, y + 11, entry.unlock.description, "11px", HUD_LABEL_COLOR);
      const status = entry.status;
      const statusText =
        status.kind === "owned"
          ? "Owned"
          : status.kind === "pending"
            ? `Earned · arrives ${new Date(status.grantAt).toLocaleString()}`
            : `${status.label} (${status.progress}/${status.needed})`;
      kit.text(kit.rowRight - 20, y, statusText, "12px", status.kind === "owned" ? HUD_ACCENT_COLOR : HUD_LABEL_COLOR).setOrigin(1, 0.5);
    });
  }
}
