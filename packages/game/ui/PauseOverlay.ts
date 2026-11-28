import * as Phaser from "phaser";
import { EventBus } from "../EventBus";
import { getAudioManager } from "../services/AudioManager";
import {
  HUD_ACCENT_COLOR,
  HUD_FONT_FAMILY,
  HUD_LABEL_COLOR,
} from "../config/ui";
import { getSettings, saveSettings } from "@kensai/settings/settings";

export interface PauseOverlayCallbacks {
  onResume: () => void;
  onQuit?: () => void;
}

export class PauseOverlay {
  private scene: Phaser.Scene;
  private callbacks: PauseOverlayCallbacks;
  private objects: Phaser.GameObjects.GameObject[] = [];

  constructor(scene: Phaser.Scene, callbacks: PauseOverlayCallbacks) {
    this.scene = scene;
    this.callbacks = callbacks;
  }

  show(): void {
    this.hide();
    this.renderPauseMenu();
  }

  private renderPauseMenu(): void {
    const cx = this.scene.scale.width / 2;
    const cy = this.scene.scale.height / 2;
    const w = this.scene.scale.width;
    const h = this.scene.scale.height;

    const overlayWidth = 380;
    const overlayHeight = 420;
    const halfH = overlayHeight / 2;

    const add = <T extends Phaser.GameObjects.GameObject>(obj: T): T => {
      if ("setScrollFactor" in obj && typeof obj.setScrollFactor === "function") {
        Reflect.apply(obj.setScrollFactor, obj, [0]);
      }
      if ("setDepth" in obj && typeof obj.setDepth === "function") {
        Reflect.apply(obj.setDepth, obj, [300]);
      }
      this.objects.push(obj);
      return obj;
    };

    add(
      this.scene.add
        .rectangle(cx, cy, w + 100, h + 100, 0x000000, 0.72)
        .setInteractive({ useHandCursor: false })
    );

    add(
      this.scene.add.rectangle(cx + 4, cy + 6, overlayWidth, overlayHeight, 0x000000, 0.5)
    );
    add(
      this.scene.add
        .rectangle(cx, cy, overlayWidth, overlayHeight, 0x0d0d18, 1)
        .setStrokeStyle(1, 0x2a2a3e)
    );
    add(this.scene.add.rectangle(cx, cy - halfH, overlayWidth, 3, 0x00d4aa, 1));

    add(
      this.scene.add
        .text(cx, cy - halfH + 40, "PAUSED", {
          fontSize: "24px",
          color: HUD_ACCENT_COLOR,
          fontFamily: HUD_FONT_FAMILY,
          fontStyle: "bold",
          letterSpacing: 4,
        })
        .setOrigin(0.5, 0.5)
    );

    const btnWidth = 220;
    const btnHeight = 40;
    const btnGap = 12;
    const startY = cy - 20;

    const resumeBtn = add(
      this.scene.add
        .rectangle(cx, startY, btnWidth, btnHeight, 0x00d4aa, 0.2)
        .setStrokeStyle(1, 0x00d4aa)
        .setInteractive({ useHandCursor: true })
    );
    add(
      this.scene.add
        .text(cx, startY, "Resume", {
          fontSize: "16px",
          color: HUD_ACCENT_COLOR,
          fontFamily: HUD_FONT_FAMILY,
          fontStyle: "bold",
        })
        .setOrigin(0.5, 0.5)
    );
    resumeBtn.on("pointerdown", () => {
      getAudioManager(this.scene)?.playSfx("menuAccept");
      this.hide();
      this.callbacks.onResume();
    });
    resumeBtn.on("pointerover", () => resumeBtn.setFillStyle(0x00d4aa, 0.35));
    resumeBtn.on("pointerout", () => resumeBtn.setFillStyle(0x00d4aa, 0.2));

    const settingsBtn = add(
      this.scene.add
        .rectangle(cx, startY + btnHeight + btnGap, btnWidth, btnHeight, 0x2a2a3e, 1)
        .setStrokeStyle(1, 0x3a3a4e)
        .setInteractive({ useHandCursor: true })
    );
    add(
      this.scene.add
        .text(cx, startY + btnHeight + btnGap, "Settings", {
          fontSize: "14px",
          color: HUD_LABEL_COLOR,
          fontFamily: HUD_FONT_FAMILY,
        })
        .setOrigin(0.5, 0.5)
    );
    settingsBtn.on("pointerdown", () => {
      getAudioManager(this.scene)?.playSfx("menuAccept");
      this.hide();
      this.renderSettingsOverlay();
    });
    settingsBtn.on("pointerover", () => settingsBtn.setFillStyle(0x3a3a4e, 1));
    settingsBtn.on("pointerout", () => settingsBtn.setFillStyle(0x2a2a3e, 1));

    const quitBtn = add(
      this.scene.add
        .rectangle(cx, startY + (btnHeight + btnGap) * 2, btnWidth, btnHeight, 0x2a2a3e, 1)
        .setStrokeStyle(1, 0x3a3a4e)
        .setInteractive({ useHandCursor: true })
    );
    add(
      this.scene.add
        .text(cx, startY + (btnHeight + btnGap) * 2, "Quit", {
          fontSize: "14px",
          color: "#ff6666",
          fontFamily: HUD_FONT_FAMILY,
        })
        .setOrigin(0.5, 0.5)
    );
    quitBtn.on("pointerdown", () => {
      getAudioManager(this.scene)?.playSfx("menuCancel");
      this.hide();
      this.callbacks.onQuit?.();
      EventBus.emit("pause-quit");
    });
    quitBtn.on("pointerover", () => quitBtn.setFillStyle(0x3a2a2a, 1));
    quitBtn.on("pointerout", () => quitBtn.setFillStyle(0x2a2a3e, 1));
  }

  private renderSettingsOverlay(): void {
    const cx = this.scene.scale.width / 2;
    const cy = this.scene.scale.height / 2;
    const w = this.scene.scale.width;
    const h = this.scene.scale.height;

    const overlayWidth = 380;
    const overlayHeight = 420;
    const halfH = overlayHeight / 2;

    const add = <T extends Phaser.GameObjects.GameObject>(obj: T): T => {
      if ("setScrollFactor" in obj && typeof obj.setScrollFactor === "function") {
        Reflect.apply(obj.setScrollFactor, obj, [0]);
      }
      if ("setDepth" in obj && typeof obj.setDepth === "function") {
        Reflect.apply(obj.setDepth, obj, [300]);
      }
      this.objects.push(obj);
      return obj;
    };

    add(
      this.scene.add
        .rectangle(cx, cy, w + 100, h + 100, 0x000000, 0.72)
        .setInteractive({ useHandCursor: false })
    );

    add(
      this.scene.add.rectangle(cx + 4, cy + 6, overlayWidth, overlayHeight, 0x000000, 0.5)
    );
    add(
      this.scene.add
        .rectangle(cx, cy, overlayWidth, overlayHeight, 0x0d0d18, 1)
        .setStrokeStyle(1, 0x2a2a3e)
    );
    add(this.scene.add.rectangle(cx, cy - halfH, overlayWidth, 3, 0x00d4aa, 1));

    add(
      this.scene.add
        .text(cx, cy - halfH + 36, "SETTINGS", {
          fontSize: "14px",
          color: HUD_ACCENT_COLOR,
          fontFamily: HUD_FONT_FAMILY,
          letterSpacing: 4,
        })
        .setOrigin(0.5, 0.5)
    );

    let settings = getSettings();

    const updateAndSave = (next: typeof settings) => {
      settings = next;
      saveSettings(settings);
      getAudioManager(this.scene)?.refreshVolumes();
    };

    // Music Volume
    const musicY = cy - 100;
    add(
      this.scene.add
        .text(cx - overlayWidth / 2 + 24, musicY, "Music", {
          fontSize: "12px",
          color: HUD_LABEL_COLOR,
          fontFamily: HUD_FONT_FAMILY,
        })
        .setOrigin(0, 0.5)
    );
    const musicValText = add(
      this.scene.add
        .text(cx + overlayWidth / 2 - 24, musicY, `${Math.round(settings.musicVolume * 100)}%`, {
          fontSize: "12px",
          color: HUD_ACCENT_COLOR,
          fontFamily: HUD_FONT_FAMILY,
        })
        .setOrigin(1, 0.5)
    );
    const musicMinus = add(
      this.scene.add
        .text(cx - 50, musicY, "−", {
          fontSize: "20px",
          color: HUD_ACCENT_COLOR,
          fontFamily: HUD_FONT_FAMILY,
          fontStyle: "bold",
        })
        .setOrigin(0.5, 0.5)
        .setInteractive({ useHandCursor: true })
    );
    const musicPlus = add(
      this.scene.add
        .text(cx + 50, musicY, "+", {
          fontSize: "20px",
          color: HUD_ACCENT_COLOR,
          fontFamily: HUD_FONT_FAMILY,
          fontStyle: "bold",
        })
        .setOrigin(0.5, 0.5)
        .setInteractive({ useHandCursor: true })
    );
    musicMinus.on("pointerdown", () => {
      const v = Math.max(0, settings.musicVolume - 0.1);
      updateAndSave({ ...settings, musicVolume: Math.round(v * 10) / 10 });
      musicValText.setText(`${Math.round(settings.musicVolume * 100)}%`);
    });
    musicPlus.on("pointerdown", () => {
      const v = Math.min(1, settings.musicVolume + 0.1);
      updateAndSave({ ...settings, musicVolume: Math.round(v * 10) / 10 });
      musicValText.setText(`${Math.round(settings.musicVolume * 100)}%`);
    });

    // SFX Volume
    const sfxY = cy - 50;

    // Accessibility toggles (take effect from the next room/run for telegraphs).
    const toggles: Array<{ readonly label: string; readonly y: number; readonly get: () => boolean; readonly set: (value: boolean) => void }> = [
      { label: "Screen shake", y: cy + 10, get: () => settings.screenShake, set: (value) => updateAndSave({ ...settings, screenShake: value }) },
      {
        label: "High-contrast warnings",
        y: cy + 55,
        get: () => settings.highContrastTelegraphs,
        set: (value) => updateAndSave({ ...settings, highContrastTelegraphs: value }),
      },
    ];
    for (const toggle of toggles) {
      add(
        this.scene.add
          .text(cx - overlayWidth / 2 + 24, toggle.y, toggle.label, { fontSize: "13px", color: HUD_LABEL_COLOR, fontFamily: HUD_FONT_FAMILY })
          .setOrigin(0, 0.5)
      );
      const valueText = add(
        this.scene.add
          .text(cx + overlayWidth / 2 - 24, toggle.y, toggle.get() ? "ON" : "OFF", { fontSize: "13px", color: HUD_ACCENT_COLOR, fontFamily: HUD_FONT_FAMILY })
          .setOrigin(1, 0.5)
          .setInteractive({ useHandCursor: true })
      );
      valueText.on("pointerdown", () => {
        toggle.set(!toggle.get());
        valueText.setText(toggle.get() ? "ON" : "OFF");
        getAudioManager(this.scene)?.playSfx("menuAccept");
      });
    }
    add(
      this.scene.add
        .text(cx - overlayWidth / 2 + 24, sfxY, "SFX", {
          fontSize: "12px",
          color: HUD_LABEL_COLOR,
          fontFamily: HUD_FONT_FAMILY,
        })
        .setOrigin(0, 0.5)
    );
    const sfxValText = add(
      this.scene.add
        .text(cx + overlayWidth / 2 - 24, sfxY, `${Math.round(settings.sfxVolume * 100)}%`, {
          fontSize: "12px",
          color: HUD_ACCENT_COLOR,
          fontFamily: HUD_FONT_FAMILY,
        })
        .setOrigin(1, 0.5)
    );
    const sfxMinus = add(
      this.scene.add
        .text(cx - 50, sfxY, "−", {
          fontSize: "20px",
          color: HUD_ACCENT_COLOR,
          fontFamily: HUD_FONT_FAMILY,
          fontStyle: "bold",
        })
        .setOrigin(0.5, 0.5)
        .setInteractive({ useHandCursor: true })
    );
    const sfxPlus = add(
      this.scene.add
        .text(cx + 50, sfxY, "+", {
          fontSize: "20px",
          color: HUD_ACCENT_COLOR,
          fontFamily: HUD_FONT_FAMILY,
          fontStyle: "bold",
        })
        .setOrigin(0.5, 0.5)
        .setInteractive({ useHandCursor: true })
    );
    sfxMinus.on("pointerdown", () => {
      const v = Math.max(0, settings.sfxVolume - 0.1);
      updateAndSave({ ...settings, sfxVolume: Math.round(v * 10) / 10 });
      sfxValText.setText(`${Math.round(settings.sfxVolume * 100)}%`);
    });
    sfxPlus.on("pointerdown", () => {
      const v = Math.min(1, settings.sfxVolume + 0.1);
      updateAndSave({ ...settings, sfxVolume: Math.round(v * 10) / 10 });
      sfxValText.setText(`${Math.round(settings.sfxVolume * 100)}%`);
    });

    // Back button
    const backBtn = add(
      this.scene.add
        .rectangle(cx, cy + halfH - 50, 180, 36, 0x2a2a3e, 1)
        .setStrokeStyle(1, 0x3a3a4e)
        .setInteractive({ useHandCursor: true })
    );
    add(
      this.scene.add
        .text(cx, cy + halfH - 50, "← Back", {
          fontSize: "13px",
          color: HUD_LABEL_COLOR,
          fontFamily: HUD_FONT_FAMILY,
        })
        .setOrigin(0.5, 0.5)
    );
    backBtn.on("pointerdown", () => {
      getAudioManager(this.scene)?.playSfx("menuCancel");
      this.hide();
      this.renderPauseMenu();
    });
    backBtn.on("pointerover", () => backBtn.setFillStyle(0x3a3a4e, 1));
    backBtn.on("pointerout", () => backBtn.setFillStyle(0x2a2a3e, 1));
  }

  hide(): void {
    this.objects.forEach((obj) => obj.destroy());
    this.objects = [];
  }

  destroy(): void {
    this.hide();
  }
}
