import type * as Phaser from "phaser";
import { EventBus } from "../EventBus";
import { HUD_ACCENT_COLOR, HUD_FONT_FAMILY, HUD_LABEL_COLOR, HUD_VALUE_COLOR, NEON } from "../config/ui";
import { drawPanel } from "./neon";
import { getSettings, keyCodeToLabel } from "@kensai/settings/settings";
import { TUTORIAL_STEPS, type TutorialStep } from "../content/tutorial";
import type { AttackStyle } from "../content/types";
import { isTouchDevice } from "../input/touch";

/** "Slash" for a melee hero, "Throw" for a ranged one. */
function attackVerb(style: AttackStyle): string {
  return style === "melee" ? "Slash" : "Throw";
}

/** Checklist wording for the on-screen controls. */
function touchHint(step: TutorialStep, style: AttackStyle): string {
  switch (step) {
    case "move":
      return `Move: drag on the ${getSettings().touchLeftHanded ? "right" : "left"} side of the screen`;
    case "attack":
      return `${attackVerb(style)} with ATK`;
    case "dodge":
      return "Dodge roll with DODGE: you can't be hit while rolling";
    case "pickup":
      return "Walk over the gold to pick it up";
    case "door":
      return "Walk through a door to start exploring";
    default: {
      const exhaustiveCheck: never = step;
      return String(exhaustiveCheck);
    }
  }
}

/**
 * First-run guide in the start room: a checklist (move, attack (slash or throw, by
 * hero), dodge, pick up gold, leave through a door) that ticks off as DungeonScene
 * reports progress.
 */
export class TutorialGuide {
  private readonly done = new Set<TutorialStep>();
  private objects: Phaser.GameObjects.GameObject[] = [];
  private active = false;
  private attackStyle: AttackStyle = "melee";

  constructor(private readonly scene: Phaser.Scene) {
    EventBus.on("tutorial-started", this.onStart);
    EventBus.on("tutorial-progress", this.onProgress);
  }

  private onStart = (attackStyle: AttackStyle): void => {
    this.attackStyle = attackStyle;
    this.active = true;
    this.done.clear();
    this.render();
  };

  private onProgress = (step: TutorialStep): void => {
    if (!this.active || this.done.has(step)) return;
    this.done.add(step);
    if (this.done.size === TUTORIAL_STEPS.length) {
      this.active = false;
      this.clear();
      EventBus.emit("tutorial-finished");
      return;
    }
    this.render();
  };

  private hint(step: TutorialStep): string {
    if (isTouchDevice()) return touchHint(step, this.attackStyle);
    const keys = getSettings().keybindings;
    const move = [keys.moveUp, keys.moveLeft, keys.moveDown, keys.moveRight].map(keyCodeToLabel).join("");
    switch (step) {
      case "move":
        return `Move with ${move} (or the left stick)`;
      case "attack":
        return `${attackVerb(this.attackStyle)} with ${keyCodeToLabel(keys.attack)} or left click`;
      case "dodge":
        return `Dodge roll with ${keyCodeToLabel(keys.dodge)}: you can't be hit while rolling`;
      case "pickup":
        return "Walk over the gold to pick it up";
      case "door":
        return "Walk through a door to start exploring";
      default: {
        const exhaustiveCheck: never = step;
        return String(exhaustiveCheck);
      }
    }
  }

  private render(): void {
    this.clear();
    const left = 24;
    const top = 120;
    const add = <T extends Phaser.GameObjects.GameObject>(object: T): T => {
      this.objects.push(object);
      return object;
    };
    const panel = add(this.scene.add.graphics().setDepth(140));
    const heading = add(
      this.scene.add
        .text(left, top - 4, "HOW TO PLAY", { fontFamily: HUD_FONT_FAMILY, fontSize: "11px", color: HUD_ACCENT_COLOR, fontStyle: "bold", letterSpacing: 3 })
        .setShadow(0, 0, HUD_ACCENT_COLOR, 8, true, true)
        .setDepth(141)
    );
    // Rows and panel follow the text size (phones enlarge text).
    const lineHeight = heading.height + 6;
    const rows = TUTORIAL_STEPS.map((step, index) => {
      const finished = this.done.has(step);
      return add(
        this.scene.add
          .text(left, top + lineHeight * (index + 1), `${finished ? "✓" : "○"} ${this.hint(step)}`, {
            fontFamily: HUD_FONT_FAMILY,
            fontSize: "12px",
            color: finished ? HUD_LABEL_COLOR : HUD_VALUE_COLOR,
          })
          .setDepth(141)
      );
    });
    const width = Math.max(heading.width, ...rows.map((row) => row.width)) + 20;
    const height = lineHeight * (rows.length + 1) + 16;
    panel.setPosition(left - 10 + width / 2, top - 8 + height / 2);
    drawPanel(panel, width, height, { accent: NEON.teal, topEdge: true });
  }

  private clear(): void {
    for (const object of this.objects) object.destroy();
    this.objects = [];
  }

  destroy(): void {
    EventBus.removeListener("tutorial-started", this.onStart);
    EventBus.removeListener("tutorial-progress", this.onProgress);
    this.clear();
  }
}
