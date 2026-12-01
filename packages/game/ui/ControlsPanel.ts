import type * as Phaser from "phaser";
import { getSettings, keyCodeToLabel, KEYBINDING_ACTIONS, type KeybindingAction } from "@kensai/settings/settings";
import { HUD_FONT_FAMILY, HUD_LABEL_COLOR, HUD_VALUE_COLOR, NEON } from "../config/ui";
import { OverlayKit } from "./OverlayKit";
import { isTouchDevice } from "../input/touch";
import { uiSize } from "./phoneLayout";

/** The on-screen controls (TouchControls), shown instead of keys on touch devices. */
const TOUCH_LINES: ReadonlyArray<readonly [string, string]> = [
  ["Move", "drag on the joystick side"],
  ["Attack (slash or throw, by hero)", "ATK"],
  ["Dodge roll", "DODGE"],
  ["Interact (chests, shop, portal)", "USE"],
  ["Talent tree", "T"],
  ["Pause", "II"],
  ["Fullscreen", "[ ]"],
];

const ACTION_LABELS: Readonly<Record<KeybindingAction, string>> = {
  moveUp: "Move up",
  moveDown: "Move down",
  moveLeft: "Move left",
  moveRight: "Move right",
  attack: "Attack (slash or throw, by hero)",
  secondary: "Ability (capstone talent)",
  dodge: "Dodge roll",
  interact: "Interact (chests, shop, portal)",
  talents: "Talent tree",
  pause: "Pause",
};

const GAMEPAD_LINES: readonly string[] = [
  "Left stick: move · Right stick: aim",
  "A: attack · B / RB: dodge",
  "X: ability · Y: interact · Back: talents · Start: pause",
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
    const width = uiSize(520);
    const height = uiSize(560);
    const { left, top } = this.kit.card(width, height);
    const centerX = left + width / 2;
    this.kit.heading(centerX, top + 30, "Controls");
    const settings = getSettings();
    const touch = isTouchDevice();
    const lines: ReadonlyArray<readonly [string, string]> = touch
      ? TOUCH_LINES
      : KEYBINDING_ACTIONS.map((action) => [ACTION_LABELS[action], keyCodeToLabel(settings.keybindings[action])] as const);
    // Rows step by their text height, so they stay apart when phones enlarge text.
    let y = top + 64;
    for (const [action, control] of lines) {
      const label = this.kit.add(this.scene.add.text(left + 40, y, action, { fontSize: "13px", color: HUD_VALUE_COLOR, fontFamily: HUD_FONT_FAMILY }));
      this.kit.add(this.scene.add.text(left + width - 40, y, control, { fontSize: "13px", color: NEON.text.gold, fontFamily: HUD_FONT_FAMILY }).setOrigin(1, 0));
      y += Math.max(26, label.height + 8);
    }
    const aimLine = touch
      ? "Aim is automatic: toward the nearest enemy in the direction you move"
      : settings.aimMode === "aim"
        ? "Mouse aims · left click slashes · right click throws"
        : "You aim where you move";
    const footerLines = [aimLine, ...GAMEPAD_LINES, touch ? "Button size and a left-handed layout are in Settings." : "Change keys on the Settings page."];
    y += 10;
    for (const line of footerLines) {
      const label = this.kit.label(centerX, y, line, "11px", HUD_LABEL_COLOR).setWordWrapWidth(width - 60);
      y += Math.max(20, label.height + 6);
    }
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
