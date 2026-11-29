import type * as Phaser from "phaser";
import { EventBus } from "../EventBus";
import { HUD_ACCENT_COLOR, HUD_FONT_FAMILY, HUD_LABEL_COLOR, HUD_VALUE_COLOR, NEON } from "../config/ui";
import { drawPanel } from "./neon";
import { getSettings, keyCodeToLabel } from "@kensai/settings/settings";
import { TUTORIAL_STEPS, type TutorialStep } from "../content/tutorial";

/**
 * First-run guide in the start room: a checklist (move, slash, throw, dodge,
 * pick up gold, leave through a door) that ticks off as DungeonScene reports progress.
 */
export class TutorialGuide {
  private readonly done = new Set<TutorialStep>();
  private objects: Phaser.GameObjects.GameObject[] = [];
  private active = false;

  constructor(private readonly scene: Phaser.Scene) {
    EventBus.on("tutorial-started", this.onStart);
    EventBus.on("tutorial-progress", this.onProgress);
  }

  private onStart = (): void => {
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
    const keys = getSettings().keybindings;
    const move = [keys.moveUp, keys.moveLeft, keys.moveDown, keys.moveRight].map(keyCodeToLabel).join("");
    switch (step) {
      case "move":
        return `Move with ${move} (or the left stick)`;
      case "slash":
        return `Slash with ${keyCodeToLabel(keys.attack)} or left click`;
      case "throw":
        return `Throw with ${keyCodeToLabel(keys.secondary)} or right click`;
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
    const width = 380;
    const height = 38 + TUTORIAL_STEPS.length * 22;
    add(drawPanel(this.scene.add.graphics({ x: left - 10 + width / 2, y: top - 14 + height / 2 }), width, height, { accent: NEON.teal, topEdge: true }).setDepth(140));
    add(
      this.scene.add
        .text(left, top - 4, "HOW TO PLAY", { fontFamily: HUD_FONT_FAMILY, fontSize: "11px", color: HUD_ACCENT_COLOR, fontStyle: "bold", letterSpacing: 3 })
        .setShadow(0, 0, HUD_ACCENT_COLOR, 8, true, true)
        .setDepth(141)
    );
    TUTORIAL_STEPS.forEach((step, index) => {
      const finished = this.done.has(step);
      add(
        this.scene.add
          .text(left, top + 18 + index * 22, `${finished ? "✓" : "○"} ${this.hint(step)}`, {
            fontFamily: HUD_FONT_FAMILY,
            fontSize: "12px",
            color: finished ? HUD_LABEL_COLOR : HUD_VALUE_COLOR,
          })
          .setDepth(141)
      );
    });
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
