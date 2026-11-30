import * as Phaser from "phaser";
import { EventBus } from "../EventBus";
import { getAudioManager } from "../services/AudioManager";
import { HUD_ACCENT_COLOR, HUD_VALUE_COLOR, NEON } from "../config/ui";
import { getSettings, saveSettings, stepVolume, type GameSettings } from "@kensai/settings/settings";
import { OverlayKit } from "./OverlayKit";
import { toggleFullscreen } from "./fullscreen";

export interface PauseOverlayCallbacks {
  onResume: () => void;
  /** Opens the Armory over the paused run; the pause menu shows again when it closes. */
  onArmory?: () => void;
  onQuit?: () => void;
}

const CARD_WIDTH = 380;
const CARD_HEIGHT = 430;
const BUTTON_WIDTH = 220;
const BUTTON_SPACING = 52;

/** Pause menu (resume, armory, settings, fullscreen, quit) and its quick settings page. */
export class PauseOverlay {
  private readonly kit: OverlayKit;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly callbacks: PauseOverlayCallbacks
  ) {
    this.kit = new OverlayKit(scene, 300);
    // The Fullscreen entry's label follows the screen, also when the tap that opened the menu went fullscreen.
    scene.scale.on(Phaser.Scale.Events.ENTER_FULLSCREEN, this.onFullscreenChange, this);
    scene.scale.on(Phaser.Scale.Events.LEAVE_FULLSCREEN, this.onFullscreenChange, this);
  }

  private showingMenu = false;

  private onFullscreenChange(): void {
    if (this.showingMenu) this.renderPauseMenu();
  }

  show(): void {
    this.renderPauseMenu();
  }

  private renderPauseMenu(): void {
    this.kit.clear();
    this.showingMenu = true;
    const { left, top } = this.kit.card(CARD_WIDTH, CARD_HEIGHT);
    const centerX = left + CARD_WIDTH / 2;
    this.kit.heading(centerX, top + 46, "Paused", HUD_ACCENT_COLOR, "24px");
    this.kit.label(centerX, top + 78, "一時停止  ·  CATCH YOUR BREATH", "10px", NEON.text.pink).setLetterSpacing(3);

    const firstY = top + 140;
    this.kit.button(centerX, firstY, BUTTON_WIDTH, "RESUME", true, () => {
      getAudioManager(this.scene)?.playSfx("menuAccept");
      this.hide();
      this.callbacks.onResume();
    }, NEON.text.green);
    const onArmory = this.callbacks.onArmory;
    if (onArmory !== undefined) {
      this.kit.button(centerX, firstY + BUTTON_SPACING, BUTTON_WIDTH, "ARMORY", true, () => {
        getAudioManager(this.scene)?.playSfx("menuAccept");
        this.hide();
        onArmory();
      }, NEON.text.violet);
    }
    const settingsY = firstY + BUTTON_SPACING * (onArmory !== undefined ? 2 : 1);
    this.kit.button(centerX, settingsY, BUTTON_WIDTH, "SETTINGS", true, () => {
      getAudioManager(this.scene)?.playSfx("menuAccept");
      this.renderSettings();
    }, NEON.text.idle);
    // Keyboard and mouse players have no on-screen fullscreen button in a run.
    const scale = this.scene.scale;
    if (scale.fullscreen.available) {
      this.kit.button(centerX, settingsY + BUTTON_SPACING, BUTTON_WIDTH, scale.isFullscreen ? "EXIT FULLSCREEN" : "FULLSCREEN", true, () => {
        toggleFullscreen(scale);
      }, NEON.text.blue, "pointerup");
    }
    const quitY = settingsY + BUTTON_SPACING * (scale.fullscreen.available ? 2 : 1);
    this.kit.button(centerX, quitY, BUTTON_WIDTH, "QUIT", true, () => {
      getAudioManager(this.scene)?.playSfx("menuCancel");
      this.hide();
      this.callbacks.onQuit?.();
      EventBus.emit("pause-quit");
    }, NEON.text.red);
  }

  private renderSettings(): void {
    this.kit.clear();
    this.showingMenu = false;
    const { left, top } = this.kit.card(CARD_WIDTH, CARD_HEIGHT);
    const centerX = left + CARD_WIDTH / 2;
    const rowLeft = left + 24;
    const rowRight = left + CARD_WIDTH - 24;
    this.kit.heading(centerX, top + 36, "Settings");

    const settings = getSettings();
    const update = (next: GameSettings): void => {
      saveSettings(next);
      getAudioManager(this.scene)?.refreshVolumes();
      this.renderSettings();
    };
    const rowLabel = (y: number, text: string): void => {
      this.kit.label(rowLeft, y, text, "13px", HUD_VALUE_COLOR).setOrigin(0, 0.5);
    };

    const volumes: ReadonlyArray<{ readonly label: string; readonly value: number; readonly apply: (value: number) => GameSettings }> = [
      { label: "Music", value: settings.musicVolume, apply: (musicVolume) => ({ ...settings, musicVolume }) },
      { label: "SFX", value: settings.sfxVolume, apply: (sfxVolume) => ({ ...settings, sfxVolume }) },
    ];
    volumes.forEach((volume, index) => {
      const y = top + 90 + index * 50;
      rowLabel(y, volume.label);
      this.kit.button(rowRight - 130, y, 40, "-", volume.value > 0, () => update(volume.apply(stepVolume(volume.value, -1))));
      this.kit.label(rowRight - 75, y, `${Math.round(volume.value * 100)}%`, "13px", HUD_ACCENT_COLOR);
      this.kit.button(rowRight - 20, y, 40, "+", volume.value < 1, () => update(volume.apply(stepVolume(volume.value, 1))));
    });

    // Accessibility toggles (take effect from the next room/run for telegraphs).
    const toggles: ReadonlyArray<{ readonly label: string; readonly value: boolean; readonly apply: (value: boolean) => GameSettings }> = [
      { label: "Screen shake", value: settings.screenShake, apply: (screenShake) => ({ ...settings, screenShake }) },
      { label: "High-contrast warnings", value: settings.highContrastTelegraphs, apply: (highContrastTelegraphs) => ({ ...settings, highContrastTelegraphs }) },
    ];
    toggles.forEach((toggle, index) => {
      const y = top + 200 + index * 50;
      rowLabel(y, toggle.label);
      this.kit.button(rowRight - 35, y, 70, toggle.value ? "ON" : "OFF", true, () => {
        getAudioManager(this.scene)?.playSfx("menuAccept");
        update(toggle.apply(!toggle.value));
      }, toggle.value ? HUD_ACCENT_COLOR : NEON.text.idle);
    });

    this.kit.button(centerX, top + CARD_HEIGHT - 50, 180, "◀  BACK", true, () => {
      getAudioManager(this.scene)?.playSfx("menuCancel");
      this.renderPauseMenu();
    }, NEON.text.amber);
  }

  hide(): void {
    this.kit.clear();
    this.showingMenu = false;
  }

  destroy(): void {
    this.scene.scale.off(Phaser.Scale.Events.ENTER_FULLSCREEN, this.onFullscreenChange, this);
    this.scene.scale.off(Phaser.Scale.Events.LEAVE_FULLSCREEN, this.onFullscreenChange, this);
    this.hide();
  }
}
