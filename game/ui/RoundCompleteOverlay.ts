import Phaser from "phaser";
import { GameState } from "../state/GameState";
import {
  HUD_ACCENT_COLOR,
  HUD_FONT_FAMILY,
  HUD_LABEL_COLOR,
  HUD_VALUE_COLOR,
} from "../config/ui";

export interface RoundCompleteOverlayCallbacks {
  onContinue: () => void;
}

export class RoundCompleteOverlay {
  private scene: Phaser.Scene;
  private callbacks: RoundCompleteOverlayCallbacks;
  private objects: Phaser.GameObjects.GameObject[] = [];

  constructor(
    scene: Phaser.Scene,
    callbacks: RoundCompleteOverlayCallbacks
  ) {
    this.scene = scene;
    this.callbacks = callbacks;
  }

  show(): void {
    this.hide();

    const gameState = GameState.get();
    const cam = this.scene.cameras.main;
    const cx = cam.width / 2;
    const cy = cam.height / 2;

    const durationMs = gameState.getRoundDurationMs();
    const minutes = Math.floor(durationMs / 60000);
    const seconds = Math.floor((durationMs % 60000) / 1000);
    const timeStr = `${minutes}:${seconds.toString().padStart(2, "0")}`;

    const round = gameState.getRound();
    const kills = gameState.getRoundKills();
    const score = gameState.getScore();

    const overlayWidth = 440;
    const overlayHeight = 320;
    const halfH = overlayHeight / 2;

    const add = <T extends Phaser.GameObjects.GameObject>(obj: T): T => {
      if ("setScrollFactor" in obj) {
        (obj as unknown as Phaser.GameObjects.Components.ScrollFactor).setScrollFactor(0);
      }
      if ("setDepth" in obj) {
        (obj as unknown as Phaser.GameObjects.Components.Depth).setDepth(200);
      }
      this.objects.push(obj);
      return obj;
    };

    // Full-screen dim
    add(
      this.scene.add
        .rectangle(cx, cy, cam.width + 100, cam.height + 100, 0x000000, 0.72)
        .setInteractive({ useHandCursor: false })
    );

    // Card shadow
    add(this.scene.add.rectangle(cx + 4, cy + 6, overlayWidth, overlayHeight, 0x000000, 0.5));

    // Card body
    add(
      this.scene.add
        .rectangle(cx, cy, overlayWidth, overlayHeight, 0x0d0d18, 1)
        .setStrokeStyle(1, 0x2a2a3e)
    );

    // Top accent bar
    add(this.scene.add.rectangle(cx, cy - halfH, overlayWidth, 3, 0x00d4aa, 1));

    // "ROUND N" label
    add(
      this.scene.add
        .text(cx, cy - halfH + 36, `ROUND ${round}`, {
          fontSize: "11px",
          color: HUD_ACCENT_COLOR,
          fontFamily: HUD_FONT_FAMILY,
          letterSpacing: 4,
        })
        .setOrigin(0.5, 0.5)
    );

    // "COMPLETE" heading
    add(
      this.scene.add
        .text(cx, cy - halfH + 62, "COMPLETE", {
          fontSize: "32px",
          color: "#ffffff",
          fontFamily: HUD_FONT_FAMILY,
          fontStyle: "bold",
        })
        .setOrigin(0.5, 0.5)
    );

    // Divider
    add(this.scene.add.rectangle(cx, cy - halfH + 92, overlayWidth - 60, 1, 0x2a2a3e, 1));

    // Stat cards
    const statY = cy + 12;
    const statSpacing = 130;
    const statDefs: { label: string; value: string; color: string }[] = [
      { label: "KILLS", value: String(kills), color: HUD_VALUE_COLOR },
      { label: "TIME",  value: timeStr,       color: HUD_VALUE_COLOR },
      { label: "SCORE", value: String(score),  color: HUD_ACCENT_COLOR },
    ];

    statDefs.forEach(({ label, value, color }, i) => {
      const x = cx + (i - 1) * statSpacing;
      add(
        this.scene.add
          .rectangle(x, statY, statSpacing - 12, 68, 0x13131f, 1)
          .setStrokeStyle(1, 0x1e1e30)
      );
      add(
        this.scene.add
          .text(x, statY - 18, label, {
            fontSize: "9px",
            color: HUD_LABEL_COLOR,
            fontFamily: HUD_FONT_FAMILY,
            letterSpacing: 2,
          })
          .setOrigin(0.5, 0.5)
      );
      add(
        this.scene.add
          .text(x, statY + 12, value, {
            fontSize: "26px",
            color,
            fontFamily: HUD_FONT_FAMILY,
            fontStyle: "bold",
          })
          .setOrigin(0.5, 0.5)
      );
    });

    // Continue button
    const btnWidth = 200;
    const btnHeight = 42;
    const btnY = cy + halfH - 40;

    const btnBg = add(
      this.scene.add
        .rectangle(cx, btnY, btnWidth, btnHeight, 0x00d4aa, 0.15)
        .setStrokeStyle(1, 0x00d4aa)
        .setInteractive({ useHandCursor: true })
    );
    btnBg.on("pointerdown", () => this.callbacks.onContinue());
    btnBg.on("pointerover", () => btnBg.setFillStyle(0x00d4aa, 0.28));
    btnBg.on("pointerout", () => btnBg.setFillStyle(0x00d4aa, 0.15));

    const btnLabel = add(
      this.scene.add
        .text(cx, btnY, "NEXT ROUND  →", {
          fontSize: "13px",
          color: HUD_ACCENT_COLOR,
          fontFamily: HUD_FONT_FAMILY,
          fontStyle: "bold",
          letterSpacing: 2,
        })
        .setOrigin(0.5, 0.5)
        .setInteractive({ useHandCursor: true })
    );
    btnLabel.on("pointerdown", () => this.callbacks.onContinue());
  }

  hide(): void {
    this.objects.forEach((obj) => obj.destroy());
    this.objects = [];
  }

  destroy(): void {
    this.hide();
  }
}
