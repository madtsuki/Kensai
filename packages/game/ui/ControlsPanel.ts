import type * as Phaser from "phaser";
import { getSettings, keyCodeToLabel, KEYBINDING_ACTIONS, type KeybindingAction } from "@kensai/settings/settings";
import { HUD_FONT_FAMILY, HUD_LABEL_COLOR, HUD_VALUE_COLOR, NEON } from "../config/ui";
import { OverlayKit } from "./OverlayKit";

const ACTION_LABELS: Readonly<Record<KeybindingAction, string>> = {
  moveUp: "Move up",
  moveDown: "Move down",
  moveLeft: "Move left",
  moveRight: "Move right",
  attack: "Slash (melee)",
  secondary: "Throw (ranged)",
  dodge: "Dodge roll",
  interact: "Interact (chests, shop, portal)",
  talents: "Talent tree",
  pause: "Pause",
};

const GAMEPAD_LINES: readonly string[] = [
  "Left stick: move · Right stick: aim",
  "A: slash · X: throw · B / RB: dodge",
  "Y: interact · Back: talents · Start: pause",
];

/** Controls screen: current keybindings, mouse and gamepad layout. */
export class ControlsPanel {
  private readonly kit: OverlayKit;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly callbacks: { readonly onClose: () => void; readonly onReplayTutorial: () => void }
  ) {
    this.kit = new OverlayKit(scene, 220);
  }

  show(): void {
    this.kit.clear();
    const width = 520;
    const height = 560;
    const { left, top } = this.kit.card(width, height);
    const centerX = left + width / 2;
    this.kit.heading(centerX, top + 30, "Controls");
    const settings = getSettings();
    KEYBINDING_ACTIONS.forEach((action, index) => {
      const y = top + 64 + index * 26;
      this.kit.add(this.scene.add.text(left + 40, y, ACTION_LABELS[action], { fontSize: "13px", color: HUD_VALUE_COLOR, fontFamily: HUD_FONT_FAMILY }));
      this.kit.add(
        this.scene.add
          .text(left + width - 40, y, keyCodeToLabel(settings.keybindings[action]), { fontSize: "13px", color: NEON.text.gold, fontFamily: HUD_FONT_FAMILY })
          .setOrigin(1, 0)
      );
    });
    const mouseY = top + 64 + KEYBINDING_ACTIONS.length * 26 + 10;
    this.kit.label(centerX, mouseY, settings.aimMode === "aim" ? "Mouse aims · left click slashes · right click throws" : "You aim where you move", "11px", HUD_LABEL_COLOR);
    GAMEPAD_LINES.forEach((line, index) => this.kit.label(centerX, mouseY + 30 + index * 20, line, "11px", HUD_LABEL_COLOR));
    this.kit.label(centerX, mouseY + 100, "Change keys on the Settings page.", "10px", HUD_LABEL_COLOR);
    this.kit.button(centerX - 100, top + height - 36, 180, "REPLAY TUTORIAL", true, () => {
      this.kit.clear();
      this.callbacks.onReplayTutorial();
    });
    this.kit.button(centerX + 100, top + height - 36, 160, "CLOSE", true, () => {
      this.kit.clear();
      this.callbacks.onClose();
    }, NEON.text.amber);
  }

  destroy(): void {
    this.kit.clear();
  }
}
