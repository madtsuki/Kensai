import type * as Phaser from "phaser";
import { HUD_ACCENT_COLOR, HUD_FONT_FAMILY, HUD_LABEL_COLOR } from "../config/ui";

/**
 * Small helper for full-screen UIScene overlays: tracks created objects, pins them
 * to the screen and destroys them together.
 */
export class OverlayKit {
  private objects: Phaser.GameObjects.GameObject[] = [];

  constructor(
    readonly scene: Phaser.Scene,
    private readonly depth = 200
  ) {}

  add<T extends Phaser.GameObjects.GameObject>(object: T): T {
    if ("setScrollFactor" in object && typeof object.setScrollFactor === "function") {
      Reflect.apply(object.setScrollFactor, object, [0]);
    }
    if ("setDepth" in object && typeof object.setDepth === "function") {
      Reflect.apply(object.setDepth, object, [this.depth]);
    }
    this.objects.push(object);
    return object;
  }

  /** Dim the screen and draw a card; returns its top-left corner. */
  card(width: number, height: number, accent = 0x00d4aa): { readonly left: number; readonly top: number } {
    const centerX = this.scene.scale.width / 2;
    const centerY = this.scene.scale.height / 2;
    this.add(
      this.scene.add
        .rectangle(centerX, centerY, this.scene.scale.width + 100, this.scene.scale.height + 100, 0x000000, 0.72)
        .setInteractive()
    );
    this.add(this.scene.add.rectangle(centerX + 4, centerY + 6, width, height, 0x000000, 0.5));
    this.add(this.scene.add.rectangle(centerX, centerY, width, height, 0x0d0d18, 1).setStrokeStyle(1, 0x2a2a3e));
    this.add(this.scene.add.rectangle(centerX, centerY - height / 2, width, 3, accent, 1));
    return { left: centerX - width / 2, top: centerY - height / 2 };
  }

  label(x: number, y: number, text: string, size = "10px", color: string = HUD_LABEL_COLOR): Phaser.GameObjects.Text {
    return this.add(
      this.scene.add.text(x, y, text, { fontSize: size, color, fontFamily: HUD_FONT_FAMILY, align: "center" }).setOrigin(0.5, 0.5)
    );
  }

  button(x: number, y: number, width: number, text: string, enabled: boolean, onClick: () => void): void {
    const background = this.add(
      this.scene.add.rectangle(x, y, width, 38, 0x00d4aa, enabled ? 0.15 : 0.05).setStrokeStyle(1, 0x00d4aa)
    );
    const caption = this.label(x, y, text, "13px", enabled ? HUD_ACCENT_COLOR : HUD_LABEL_COLOR);
    if (!enabled) return;
    for (const target of [background, caption]) {
      target.setInteractive({ useHandCursor: true });
      target.on("pointerdown", onClick);
    }
    background.on("pointerover", () => background.setFillStyle(0x00d4aa, 0.28));
    background.on("pointerout", () => background.setFillStyle(0x00d4aa, 0.15));
  }

  clear(): void {
    for (const object of this.objects) object.destroy();
    this.objects = [];
  }
}
