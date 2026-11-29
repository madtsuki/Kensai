import * as Phaser from "phaser";
import { getAudioManager } from "../services/AudioManager";
import { ApiError, type Profile, type RunHistoryEntry } from "../services/ApiService";
import { getPlatform } from "../platform";
import { MetaState } from "../state/MetaState";
import { reportError } from "../services/errorReporting";
import { HUD_ACCENT_COLOR, HUD_LABEL_COLOR, HUD_SCORE_COLOR, HUD_VALUE_COLOR, MENU_SCREEN_STYLE } from "../config/ui";
import { MenuScreenKit } from "../ui/MenuScreenKit";
import { TextEntry } from "../ui/TextEntry";
import { paginate } from "../ui/armoryModel";
import { accountSummary, HISTORY_COLUMNS, historyRow, totalCells, type RecordsTab } from "../ui/recordsModel";

const HISTORY_PAGE_SIZE = 10;
const HISTORY_ROW_HEIGHT = 42;
/** Left edge of each history column, as a fraction of the row width. */
const HISTORY_COLUMN_STARTS: readonly number[] = [0.02, 0.14, 0.3, 0.42, 0.53, 0.63, 0.77, 0.88];
const NAME_MAX_LENGTH = 20;

const TABS: ReadonlyArray<{ readonly id: RecordsTab; readonly label: string }> = [
  { id: "overview", label: "Profile" },
  { id: "history", label: "Run history" },
];

type Loaded<T> = { readonly status: "loading" } | { readonly status: "offline" } | { readonly status: "error" } | { readonly status: "ready"; readonly value: T };

type NameEditor = { readonly editing: false } | { readonly editing: true; readonly draft: string; readonly entry: TextEntry };

/**
 * The profile page's header, totals and account basics and the stats page's
 * run history, in the game. Account security (sign-up, password, export,
 * delete) stays on the website; this links there.
 */
export class RecordsScene extends Phaser.Scene {
  private kit: MenuScreenKit | null = null;
  private tab: RecordsTab = "overview";
  private profile: Loaded<Profile> = { status: "loading" };
  private history: Loaded<RunHistoryEntry[]> = { status: "loading" };
  private page = 0;
  private nameEditor: NameEditor = { editing: false };
  private notice = "";
  private noticeColor: string = MENU_SCREEN_STYLE.errorColor;

  constructor() {
    super({ key: "RecordsScene" });
  }

  init() {
    this.tab = "overview";
    this.profile = { status: "loading" };
    this.history = { status: "loading" };
    this.page = 0;
    this.nameEditor = { editing: false };
    this.notice = "";
  }

  create() {
    this.cameras.main.setBackgroundColor(MENU_SCREEN_STYLE.background);
    this.kit = new MenuScreenKit(this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.stopEditing();
      this.kit?.clear();
      this.kit = null;
    });
    this.render();
    void this.loadProfile();
    void this.loadHistory();
  }

  private async loadProfile(): Promise<void> {
    try {
      const profile = await getPlatform().getProfile();
      if (profile === null) {
        this.profile = { status: "offline" };
      } else {
        MetaState.get().applyServerProfile(profile);
        this.profile = { status: "ready", value: profile };
      }
    } catch (error) {
      reportError(error);
      this.profile = { status: "error" };
    }
    this.render();
  }

  private async loadHistory(): Promise<void> {
    try {
      const runs = await getPlatform().getRunHistory();
      this.history = runs === null ? { status: "offline" } : { status: "ready", value: runs };
    } catch (error) {
      reportError(error);
      this.history = { status: "error" };
    }
    this.render();
  }

  private render(): void {
    const kit = this.kit;
    if (kit === null) return;
    kit.clear();
    const name = this.profile.status === "ready" ? this.profile.value.displayName : "Records";
    const souls = this.profile.status === "ready" ? this.profile.value.souls : MetaState.get().getSouls();
    kit.title(name, `${souls} souls`);
    kit.tabs(TABS, this.tab, (tab) => {
      this.stopEditing();
      this.tab = tab;
      this.page = 0;
      this.notice = "";
      this.render();
    });
    kit.back(() => {
      getAudioManager(this)?.playSfx("menuCancel");
      this.scene.start("MenuScene");
    });

    if (this.tab === "overview") this.renderOverview(kit);
    else this.renderHistory(kit);
    kit.message(this.notice, this.noticeColor);
  }

  /** Shared loading, offline and error states; returns the value when ready. */
  private whenReady<T>(kit: MenuScreenKit, loaded: Loaded<T>, what: string): T | null {
    switch (loaded.status) {
      case "loading":
        kit.label(kit.centerX, 360, "Loading...", "14px");
        return null;
      case "offline":
        kit.label(kit.centerX, 340, `Your ${what} lives on the Kensai server.`, "16px", HUD_VALUE_COLOR);
        kit.label(kit.centerX, 372, "Play online to save runs to your profile.", "12px");
        return null;
      case "error":
        kit.label(kit.centerX, 360, `Could not load your ${what}. Try again later.`, "14px", MENU_SCREEN_STYLE.errorColor);
        return null;
      case "ready":
        return loaded.value;
      default: {
        const exhaustiveCheck: never = loaded;
        throw new Error(`Unhandled load state: ${JSON.stringify(exhaustiveCheck)}`);
      }
    }
  }

  private renderOverview(kit: MenuScreenKit): void {
    const profile = this.whenReady(kit, this.profile, "profile");
    if (profile === null) return;
    const top = MENU_SCREEN_STYLE.contentTop;
    kit.label(kit.centerX, top + 6, accountSummary(profile), "13px", HUD_LABEL_COLOR);

    const cells = totalCells(profile);
    const cellWidth = MENU_SCREEN_STYLE.rowWidth / cells.length;
    cells.forEach((cell, index) => {
      const x = kit.rowLeft + index * cellWidth + cellWidth / 2;
      kit.add(this.add.rectangle(x, top + 80, cellWidth - 12, 84, MENU_SCREEN_STYLE.rowFill, 1).setStrokeStyle(1, MENU_SCREEN_STYLE.rowStroke));
      kit.label(x, top + 60, cell.label, "12px", HUD_LABEL_COLOR);
      kit.label(x, top + 92, String(cell.value), "26px", HUD_SCORE_COLOR).setFontStyle("bold");
    });

    const accountTop = top + 170;
    kit.text(kit.rowLeft, accountTop, "Account", "14px", MENU_SCREEN_STYLE.warningColor);
    if (!profile.isGuest) this.renderRename(kit, profile, accountTop + 50);
    const accountUrl = getPlatform().accountPageUrl();
    if (accountUrl !== null) {
      const label = profile.isGuest ? "CREATE AN ACCOUNT" : "MANAGE ACCOUNT";
      kit.button(kit.centerX, accountTop + 130, 260, label, true, () => this.openAccountPage(accountUrl));
      kit.label(kit.centerX, accountTop + 166, "Sign-up, password, linked logins, data export and deletion open on the Kensai website.", "11px");
    }
  }

  private renderRename(kit: MenuScreenKit, profile: Profile, y: number): void {
    const editor = this.nameEditor;
    kit.text(kit.rowLeft, y, "Display name", "12px", HUD_LABEL_COLOR);
    const shown = editor.editing ? `${editor.draft}_` : profile.displayName;
    kit.add(this.add.rectangle(kit.centerX - 40, y, 360, 38, MENU_SCREEN_STYLE.rowFill, 1).setStrokeStyle(1, editor.editing ? 0x00d4aa : MENU_SCREEN_STYLE.rowStroke));
    kit.label(kit.centerX - 40, y, shown, "16px", editor.editing ? HUD_ACCENT_COLOR : HUD_VALUE_COLOR);
    if (editor.editing) {
      kit.button(kit.rowRight - 220, y, 120, "SAVE", true, () => void this.saveName(editor.draft));
      kit.button(kit.rowRight - 80, y, 120, "CANCEL", true, () => this.cancelEditing());
      kit.label(kit.centerX - 40, y + 32, "Type a name, Enter to save, Esc to cancel", "10px");
    } else {
      kit.button(kit.rowRight - 80, y, 120, "RENAME", true, () => this.startEditing(profile.displayName));
    }
  }

  private startEditing(current: string): void {
    this.notice = "";
    const entry = new TextEntry(this, {
      initial: current,
      maxLength: NAME_MAX_LENGTH,
      onChange: (draft) => {
        this.nameEditor = { editing: true, draft, entry };
        this.render();
      },
      onSubmit: (draft) => void this.saveName(draft),
      onCancel: () => this.cancelEditing(),
    });
    this.nameEditor = { editing: true, draft: current, entry };
    if (!entry.start()) this.nameEditor = { editing: false };
    this.render();
  }

  private stopEditing(): void {
    if (this.nameEditor.editing) this.nameEditor.entry.stop();
    this.nameEditor = { editing: false };
  }

  private cancelEditing(): void {
    this.stopEditing();
    this.render();
  }

  private async saveName(draft: string): Promise<void> {
    this.stopEditing();
    if (this.profile.status !== "ready") return;
    const profile = this.profile.value;
    try {
      const saved = await getPlatform().renameAccount(draft);
      if (saved === null) {
        this.showNotice("Renaming needs the Kensai server.", MENU_SCREEN_STYLE.errorColor);
        return;
      }
      this.profile = { status: "ready", value: { ...profile, displayName: saved } };
      getAudioManager(this)?.playSfx("menuAccept");
      this.showNotice("Name saved.", HUD_ACCENT_COLOR);
    } catch (error) {
      if (!(error instanceof ApiError)) reportError(error);
      this.showNotice(error instanceof ApiError && error.message !== "" ? error.message : "Could not change the name.", MENU_SCREEN_STYLE.errorColor);
    }
  }

  private showNotice(text: string, color: string): void {
    this.notice = text;
    this.noticeColor = color;
    this.render();
  }

  private openAccountPage(url: string): void {
    getAudioManager(this)?.playSfx("menuAccept");
    if (typeof window !== "undefined") window.open(url, "_blank", "noopener");
  }

  private renderHistory(kit: MenuScreenKit): void {
    const runs = this.whenReady(kit, this.history, "run history");
    if (runs === null) return;
    if (runs.length === 0) {
      kit.label(kit.centerX, 360, "Play a run to see it here.", "14px");
      return;
    }
    const top = MENU_SCREEN_STYLE.contentTop;
    const columnX = (index: number): number => kit.rowLeft + (HISTORY_COLUMN_STARTS[index] ?? 0) * MENU_SCREEN_STYLE.rowWidth;
    HISTORY_COLUMNS.forEach((column, index) => kit.text(columnX(index), top, column, "12px", HUD_LABEL_COLOR));
    const view = paginate(runs, this.page, HISTORY_PAGE_SIZE);
    view.items.forEach((run, rowIndex) => {
      const y = top + 36 + rowIndex * HISTORY_ROW_HEIGHT;
      kit.add(this.add.rectangle(kit.centerX, y, MENU_SCREEN_STYLE.rowWidth, HISTORY_ROW_HEIGHT - 6, MENU_SCREEN_STYLE.rowFill, 1).setStrokeStyle(1, MENU_SCREEN_STYLE.rowStroke));
      const row = historyRow(run);
      HISTORY_COLUMNS.forEach((column, index) => {
        const color = column === "Floor" && run.result?.victory === true ? MENU_SCREEN_STYLE.warningColor : HUD_VALUE_COLOR;
        kit.text(columnX(index), y, row[column], "13px", color);
      });
    });
    kit.label(kit.centerX, MENU_SCREEN_STYLE.pagerY + 26, "Your last 25 runs", "10px");
    kit.pager(view.page, view.pageCount, (page) => {
      this.page = page;
      this.render();
    });
  }
}
