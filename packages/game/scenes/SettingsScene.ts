import * as Phaser from "phaser";
import {
  AIM_MODE_TEXT,
  AIM_MODES,
  defaultSettings,
  getSettings,
  KEYBINDING_ACTIONS,
  KEYBINDING_LABELS,
  keyCodeToLabel,
  loadSettingsFromApi,
  saveSettings,
  stepVolume,
  TOUCH_BUTTON_SIZE_TEXT,
  TOUCH_BUTTON_SIZES,
  type GameSettings,
  type KeybindingAction,
} from "@kensai/settings/settings";
import { getAudioManager } from "../services/AudioManager";
import { getPlatform } from "../platform";
import { HUD_ACCENT_COLOR, HUD_LABEL_COLOR, HUD_VALUE_COLOR, MENU_SCREEN_STYLE, NEON } from "../config/ui";
import { MenuScreenKit } from "../ui/MenuScreenKit";
import { isTouchDevice } from "../input/touch";

type SettingsTab = "general" | "keys" | "touch";

/** Touch devices get their on-screen controls where keyboards get key bindings. */
function settingsTabs(touch: boolean): ReadonlyArray<{ readonly id: SettingsTab; readonly label: string }> {
  return [{ id: "general", label: "General" }, touch ? { id: "touch", label: "Touch controls" } : { id: "keys", label: "Key bindings" }];
}

const TOUCH_AIM_TEXT = "Aim: automatic, toward the nearest enemy in the direction you move.";

const ROW_SPACING = 64;
const KEY_ROW_SPACING = 44;
const KEY_ROWS_PER_COLUMN = 5;
const ESCAPE_KEY_CODE = 27;

/**
 * Every setting from the website's settings page, from the main menu: audio,
 * screen shake, high-contrast warnings, aim mode and key bindings. Saves the
 * same way (local storage, synced to the account).
 */
export class SettingsScene extends Phaser.Scene {
  private kit: MenuScreenKit | null = null;
  private settings: GameSettings = getSettings();
  private tab: SettingsTab = "general";
  private listeningFor: KeybindingAction | null = null;
  private readonly touch = isTouchDevice();
  private readonly onKeyDown = (event: KeyboardEvent): void => this.captureBinding(event);

  constructor() {
    super({ key: "SettingsScene" });
  }

  init() {
    this.settings = getSettings();
    this.tab = "general";
    this.listeningFor = null;
  }

  create() {
    this.kit = new MenuScreenKit(this);
    this.input.keyboard?.on("keydown", this.onKeyDown);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.keyboard?.off("keydown", this.onKeyDown);
      this.kit?.clear();
      this.kit = null;
    });
    this.render();
    // The account copy wins over this device's, as on the website. Offline builds have no account.
    if (getPlatform().id !== "itch") {
      void loadSettingsFromApi().then(() => {
        this.settings = getSettings();
        getAudioManager(this)?.refreshVolumes();
        this.render();
      });
    }
  }

  update(time: number, delta: number): void {
    this.kit?.update(time, delta);
  }

  private persist(next: GameSettings): void {
    this.settings = next;
    saveSettings(next);
    getAudioManager(this)?.refreshVolumes();
    this.render();
  }

  private render(): void {
    const kit = this.kit;
    if (kit === null) return;
    kit.clear();
    kit.title("Settings", "Saved on this device and to your account", "設定  ·  TUNE YOUR BLADE");
    kit.tabs(settingsTabs(this.touch), this.tab, (tab) => {
      this.listeningFor = null;
      this.tab = tab;
      this.render();
    });
    kit.back(() => {
      getAudioManager(this)?.playSfx("menuCancel");
      this.scene.start("MenuScene");
    });
    switch (this.tab) {
      case "general":
        this.renderGeneral(kit);
        return;
      case "keys":
        this.renderKeys(kit);
        return;
      case "touch":
        this.renderTouch(kit);
        return;
      default: {
        const exhaustiveCheck: never = this.tab;
        throw new Error(`Unhandled tab: ${String(exhaustiveCheck)}`);
      }
    }
  }

  /** Same options as the website's settings page: button size and a left-handed layout. */
  private renderTouch(kit: MenuScreenKit): void {
    const settings = this.settings;
    const top = MENU_SCREEN_STYLE.contentTop + 20;
    kit.text(kit.rowLeft, top, "Button size", "15px", HUD_VALUE_COLOR);
    TOUCH_BUTTON_SIZES.forEach((size, index) => {
      const selected = settings.touchButtonSize === size;
      kit.chip(kit.rowRight - 380 + index * 160, top, 140, TOUCH_BUTTON_SIZE_TEXT[size].label.toUpperCase(), selected, () =>
        this.persist({ ...settings, touchButtonSize: size })
      );
    });
    this.toggleRow(kit, top + ROW_SPACING, "Left-handed (buttons left, joystick right)", settings.touchLeftHanded, (touchLeftHanded) =>
      this.persist({ ...settings, touchLeftHanded })
    );
    kit.text(kit.rowLeft, top + ROW_SPACING * 2, "Changes apply from your next run.", "11px", HUD_LABEL_COLOR);
  }

  private renderGeneral(kit: MenuScreenKit): void {
    const settings = this.settings;
    const top = MENU_SCREEN_STYLE.contentTop + 20;
    this.volumeRow(kit, top, "Music volume", settings.musicVolume, (musicVolume) => this.persist({ ...settings, musicVolume }));
    this.volumeRow(kit, top + ROW_SPACING, "SFX volume", settings.sfxVolume, (sfxVolume) => this.persist({ ...settings, sfxVolume }));
    this.toggleRow(kit, top + ROW_SPACING * 2, "Screen shake", settings.screenShake, (screenShake) => this.persist({ ...settings, screenShake }));
    this.toggleRow(kit, top + ROW_SPACING * 3, "High-contrast attack warnings (colorblind friendly)", settings.highContrastTelegraphs, (highContrastTelegraphs) =>
      this.persist({ ...settings, highContrastTelegraphs })
    );

    const aimY = top + ROW_SPACING * 4;
    // Touch play aims for the player; the mouse and keyboard aim modes do not apply.
    if (this.touch) {
      kit.text(kit.rowLeft, aimY, TOUCH_AIM_TEXT, "13px", HUD_LABEL_COLOR);
      return;
    }
    kit.text(kit.rowLeft, aimY, "Aim mode", "15px", HUD_VALUE_COLOR);
    AIM_MODES.forEach((mode, index) => {
      const selected = settings.aimMode === mode;
      kit.chip(kit.rowRight - 340 + index * 200, aimY, 180, AIM_MODE_TEXT[mode].label.toUpperCase(), selected, () => this.persist({ ...settings, aimMode: mode }));
    });
    kit.text(kit.rowLeft, aimY + 34, AIM_MODE_TEXT[settings.aimMode].description, "11px", HUD_LABEL_COLOR);
  }

  private volumeRow(kit: MenuScreenKit, y: number, label: string, value: number, onChange: (value: number) => void): void {
    kit.text(kit.rowLeft, y, label, "15px", HUD_VALUE_COLOR);
    kit.button(kit.rowRight - 260, y, 60, "-", value > 0, () => onChange(stepVolume(value, -1)));
    kit.label(kit.rowRight - 160, y, `${Math.round(value * 100)}%`, "15px", HUD_ACCENT_COLOR);
    kit.button(kit.rowRight - 60, y, 60, "+", value < 1, () => onChange(stepVolume(value, 1)));
  }

  private toggleRow(kit: MenuScreenKit, y: number, label: string, value: boolean, onChange: (value: boolean) => void): void {
    kit.text(kit.rowLeft, y, label, "15px", HUD_VALUE_COLOR);
    kit.button(kit.rowRight - 60, y, 120, value ? "ON" : "OFF", true, () => onChange(!value), value ? HUD_ACCENT_COLOR : NEON.text.idle);
  }

  private renderKeys(kit: MenuScreenKit): void {
    const top = MENU_SCREEN_STYLE.contentTop + 20;
    const columnWidth = MENU_SCREEN_STYLE.rowWidth / 2;
    KEYBINDING_ACTIONS.forEach((action, index) => {
      const column = Math.floor(index / KEY_ROWS_PER_COLUMN);
      const x = kit.rowLeft + column * columnWidth;
      const y = top + (index % KEY_ROWS_PER_COLUMN) * KEY_ROW_SPACING;
      kit.text(x + 10, y, KEYBINDING_LABELS[action], "14px", HUD_VALUE_COLOR);
      const listening = this.listeningFor === action;
      const caption = listening ? "PRESS A KEY..." : keyCodeToLabel(this.settings.keybindings[action]);
      kit.button(x + columnWidth - 110, y, 180, caption, this.listeningFor === null || listening, () => {
        this.listeningFor = listening ? null : action;
        this.render();
      });
    });
    const footerY = top + KEY_ROWS_PER_COLUMN * KEY_ROW_SPACING + 20;
    kit.label(kit.centerX, footerY, this.listeningFor === null ? "Click a key to change it." : "Press the new key, or Escape to cancel.", "12px", MENU_SCREEN_STYLE.warningColor);
    kit.button(kit.centerX, footerY + 60, 240, "RESET TO DEFAULTS", this.listeningFor === null, () => this.persist(defaultSettings()));
  }

  private captureBinding(event: KeyboardEvent): void {
    const action = this.listeningFor;
    if (action === null) return;
    event.preventDefault();
    this.listeningFor = null;
    const code = event.keyCode;
    if (code === ESCAPE_KEY_CODE || code === 0) {
      this.render();
      return;
    }
    // Keys bound after boot also need the browser default (scrolling, ...) blocked.
    this.input.keyboard?.addCapture(code);
    this.persist({ ...this.settings, keybindings: { ...this.settings.keybindings, [action]: code } });
  }
}
