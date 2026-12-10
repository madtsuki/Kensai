import * as Phaser from "phaser";
import { getAudioManager } from "../services/AudioManager";
import { ApiError, type Profile, type RunHistoryEntry } from "../services/ApiService";
import { getPlatform } from "../platform";
import { MetaState } from "../state/MetaState";
import { reportError } from "../services/errorReporting";
import { runDeviceSignIn, type DeviceSignInState } from "../services/deviceSignIn";
import { HUD_ACCENT_COLOR, HUD_LABEL_COLOR, HUD_SCORE_COLOR, HUD_VALUE_COLOR, MEDAL_TOAST_STYLE, MENU_SCREEN_STYLE, NEON } from "../config/ui";
import { medalIconKey } from "../content/medalIcons";
import { MenuScreenKit } from "../ui/MenuScreenKit";
import { TextEntry } from "../ui/TextEntry";
import { paginate } from "../ui/armoryModel";
import { accountSummary, exclusiveEntries, HISTORY_COLUMNS, historyRow, medalTotals, totalCells, type RecordsTab } from "../ui/recordsModel";

const MEDAL_COLUMNS = 4;
const HISTORY_PAGE_SIZE = 10;
const HISTORY_ROW_HEIGHT = 42;
/** Left edge of each history column, as a fraction of the row width. */
const HISTORY_COLUMN_STARTS: readonly number[] = [0.02, 0.14, 0.3, 0.42, 0.53, 0.63, 0.77, 0.88];
const NAME_MAX_LENGTH = 20;

const TABS: ReadonlyArray<{ readonly id: RecordsTab; readonly label: string }> = [
  { id: "overview", label: "Profile" },
  { id: "medals", label: "Medals" },
  { id: "history", label: "Run history" },
];

type Loaded<T> = { readonly status: "loading" } | { readonly status: "offline" } | { readonly status: "error" } | { readonly status: "ready"; readonly value: T };

type NameEditor = { readonly editing: false } | { readonly editing: true; readonly draft: string; readonly entry: TextEntry };

/**
 * The profile page's header, totals, account basics, medals and exclusives
 * and the stats page's run history, in the game. Guests sign in with madtsuki here: on our site
 * through the site's redirect, elsewhere with a code approved at madtsuki.com/device
 * (`PlatformAdapter.accountSignIn`). Other devices, export and delete stay on the website; this
 * links there where there is one.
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
  /** A device sign-in in progress (null when none); `signInRun` tells a cancelled one apart. */
  private signIn: DeviceSignInState | null = null;
  private signInRun = 0;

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
    this.signIn = null;
  }

  create() {
    this.kit = new MenuScreenKit(this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.stopEditing();
      this.cancelSignIn();
      this.kit?.clear();
      this.kit = null;
    });
    this.render();
    void this.loadProfile();
    void this.loadHistory();
  }

  update(time: number, delta: number): void {
    this.kit?.update(time, delta);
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
    kit.title(name, `${souls} souls`, "記録  ·  YOUR LEGEND");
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

    switch (this.tab) {
      case "overview":
        this.renderOverview(kit);
        break;
      case "medals":
        this.renderMedals(kit);
        break;
      case "history":
        this.renderHistory(kit);
        break;
      default: {
        const exhaustiveCheck: never = this.tab;
        throw new Error(`Unhandled records tab: ${String(exhaustiveCheck)}`);
      }
    }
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
      kit.panel(x, top + 80, cellWidth - 12, 84, NEON.teal, true);
      kit.label(x, top + 60, cell.label, "12px", HUD_LABEL_COLOR);
      kit.label(x, top + 92, String(cell.value), "26px", HUD_SCORE_COLOR).setFontStyle("bold");
    });

    const accountTop = top + 170;
    kit.text(kit.rowLeft, accountTop, "Account", "14px", MENU_SCREEN_STYLE.warningColor);
    if (profile.isGuest) {
      this.renderSignIn(kit, accountTop + 60);
      return;
    }
    this.renderRename(kit, profile, accountTop + 50);
    const platform = getPlatform();
    const accountUrl = platform.accountPageUrl();
    if (accountUrl !== null) {
      kit.button(kit.centerX, accountTop + 130, 260, "MANAGE ACCOUNT", true, () => this.openAccountPage(accountUrl));
      kit.label(kit.centerX, accountTop + 166, "Other devices, data export and deletion open on the Kensai website.", "11px");
    } else if (platform.accountSignIn === "device") {
      kit.button(kit.centerX, accountTop + 130, 200, "SIGN OUT", true, () => void this.signOut());
      kit.label(kit.centerX, accountTop + 166, "Signs this game out of your account. You go on as a new guest.", "11px");
    }
  }

  /** A guest's way into an account: one button, then the code to approve on device builds. */
  private renderSignIn(kit: MenuScreenKit, y: number): void {
    const state = this.signIn;
    if (state === null || state.phase === "cancelled" || state.phase === "failed") {
      kit.button(kit.centerX, y, 320, "SIGN IN WITH MADTSUKI", true, () => void this.startSignIn());
      kit.label(kit.centerX, y + 36, "One madtsuki account works in every madtsuki game. Your guest progress comes with you.", "11px");
      return;
    }
    switch (state.phase) {
      case "starting":
        kit.label(kit.centerX, y, "Getting a sign-in code...", "14px", HUD_VALUE_COLOR);
        return;
      case "signed-in":
        kit.label(kit.centerX, y, "Signed in. Loading your profile...", "14px", HUD_ACCENT_COLOR);
        return;
      case "waiting": {
        const { code } = state;
        kit.panel(kit.centerX, y + 70, 560, 170, NEON.teal, true);
        kit.label(kit.centerX, y + 12, `Go to ${code.verificationUri.replace(/^https?:\/\//, "")} and enter`, "13px", HUD_LABEL_COLOR);
        kit.label(kit.centerX, y + 56, code.userCode, "34px", HUD_SCORE_COLOR).setFontStyle("bold").setLetterSpacing(6);
        kit.label(kit.centerX, y + 98, "Approve Kensai there. This screen updates by itself.", "11px");
        kit.label(kit.centerX, y + 128, "Waiting for approval...", "12px", HUD_ACCENT_COLOR);
        kit.button(kit.centerX - 130, y + 196, 240, "OPEN MADTSUKI.COM", true, () => this.openAccountPage(code.verificationUriComplete));
        kit.button(kit.centerX + 130, y + 196, 160, "CANCEL", true, () => {
          this.cancelSignIn();
          this.render();
        });
        return;
      }
      default: {
        const exhaustiveCheck: never = state;
        throw new Error(`Unhandled sign-in state: ${JSON.stringify(exhaustiveCheck)}`);
      }
    }
  }

  private async startSignIn(): Promise<void> {
    getAudioManager(this)?.playSfx("menuAccept");
    this.notice = "";
    const platform = getPlatform();
    if (platform.accountSignIn === "redirect") {
      // The page leaves for madtsuki.com and comes back signed in.
      if (!(await platform.startRedirectSignIn("/game"))) this.showNotice("Could not start madtsuki sign-in. Try again later.", MENU_SCREEN_STYLE.errorColor);
      return;
    }
    this.cancelSignIn();
    const run = this.signInRun;
    const final = await runDeviceSignIn({
      start: () => platform.startDeviceSignIn(),
      poll: (requestId) => platform.pollDeviceSignIn(requestId),
      wait: (ms) => new Promise((resolve) => this.time.delayedCall(ms, () => resolve())),
      cancelled: () => run !== this.signInRun || this.kit === null,
      onState: (state) => {
        if (run !== this.signInRun || this.kit === null) return;
        this.signIn = state;
        this.render();
      },
    });
    if (run !== this.signInRun || this.kit === null) return;
    if (final.phase === "failed") this.showNotice(final.message, MENU_SCREEN_STYLE.errorColor);
    if (final.phase !== "signed-in") return;
    getAudioManager(this)?.playSfx("menuAccept");
    this.signIn = null;
    await this.reloadAfterAccountChange();
    if (this.profile.status === "ready") this.showNotice(`Signed in as ${this.profile.value.displayName}.`, HUD_ACCENT_COLOR);
  }

  /** Stops a device sign-in in progress (its next poll never goes out). */
  private cancelSignIn(): void {
    this.signInRun += 1;
    this.signIn = null;
  }

  private async signOut(): Promise<void> {
    getAudioManager(this)?.playSfx("menuCancel");
    if (!(await getPlatform().signOut())) return;
    await this.reloadAfterAccountChange();
    this.showNotice("Signed out. Playing as a guest.", HUD_ACCENT_COLOR);
  }

  /** The session changed hands: load the new player's profile and runs into the menus. */
  private async reloadAfterAccountChange(): Promise<void> {
    this.profile = { status: "loading" };
    this.history = { status: "loading" };
    this.render();
    await Promise.all([this.loadProfile(), this.loadHistory()]);
  }

  private renderRename(kit: MenuScreenKit, profile: Profile, y: number): void {
    const editor = this.nameEditor;
    kit.text(kit.rowLeft, y, "Display name", "12px", HUD_LABEL_COLOR);
    const shown = editor.editing ? `${editor.draft}_` : profile.displayName;
    kit.panel(kit.centerX - 40, y, 360, 38, editor.editing ? NEON.teal : undefined, editor.editing);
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

  private renderMedals(kit: MenuScreenKit): void {
    const profile = this.whenReady(kit, this.profile, "medals");
    if (profile === null) return;
    kit.text(kit.rowLeft, MENU_SCREEN_STYLE.contentTop - 14, "Earned in runs. Rare medals unlock exclusive skins that can't be bought.", "12px", HUD_LABEL_COLOR);
    const cellWidth = MENU_SCREEN_STYLE.rowWidth / MEDAL_COLUMNS;
    const totals = medalTotals(profile);
    totals.forEach((medal, index) => {
      const column = index % MEDAL_COLUMNS;
      const line = Math.floor(index / MEDAL_COLUMNS);
      const x = kit.rowLeft + column * cellWidth + cellWidth / 2;
      const y = MENU_SCREEN_STYLE.contentTop + 20 + line * 52;
      kit.panel(x, y, cellWidth - 10, 44);
      kit.add(this.add.image(x - cellWidth / 2 + 24, y, medalIconKey(medal.id)).setScale(1.25).setAlpha(medal.count > 0 ? 1 : 0.35));
      kit.label(x + 10, y - 9, medal.name, "11px", MEDAL_TOAST_STYLE.rarityTextColors[medal.rarity]);
      kit.label(x + 10, y + 10, String(medal.count), "16px", HUD_VALUE_COLOR);
    });

    const medalRows = Math.ceil(totals.length / MEDAL_COLUMNS);
    const exclusivesTop = MENU_SCREEN_STYLE.contentTop + 20 + medalRows * 52 + 10;
    kit.text(kit.rowLeft, exclusivesTop, "Exclusives", "13px", MENU_SCREEN_STYLE.warningColor);
    exclusiveEntries(profile).forEach((entry, index) => {
      const y = exclusivesTop + 40 + index * 50;
      kit.panel(kit.centerX, y, MENU_SCREEN_STYLE.rowWidth, 44, entry.status.kind === "owned" ? NEON.gold : undefined);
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

  private renderHistory(kit: MenuScreenKit): void {
    const runs = this.whenReady(kit, this.history, "run history");
    if (runs === null) return;
    if (runs.length === 0) {
      kit.label(kit.centerX, 360, "Play a run to see it here.", "14px");
      return;
    }
    const top = MENU_SCREEN_STYLE.contentTop;
    const columnX = (index: number): number => kit.rowLeft + (HISTORY_COLUMN_STARTS[index] ?? 0) * MENU_SCREEN_STYLE.rowWidth;
    HISTORY_COLUMNS.forEach((column, index) => kit.text(columnX(index), top, column.toUpperCase(), "11px", NEON.text.label).setLetterSpacing(3));
    const view = paginate(runs, this.page, HISTORY_PAGE_SIZE);
    view.items.forEach((run, rowIndex) => {
      const y = top + 36 + rowIndex * HISTORY_ROW_HEIGHT;
      kit.panel(kit.centerX, y, MENU_SCREEN_STYLE.rowWidth, HISTORY_ROW_HEIGHT - 6, run.result?.victory === true ? NEON.gold : undefined);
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
