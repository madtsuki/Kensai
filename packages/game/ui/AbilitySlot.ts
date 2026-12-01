import type * as Phaser from "phaser";
import { ABILITY_SLOT_STYLE, HUD_FONT_FAMILY } from "../config/ui";
import { ABILITIES, type AbilityId } from "../content/abilities";
import { talentIconKey } from "../content/talents";
import { getSettings, keyCodeToLabel } from "@kensai/settings/settings";
import { drawCorners } from "./neon";

const STYLE = ABILITY_SLOT_STYLE;

/**
 * The learned capstone ability at the bottom centre of the run screen: its icon,
 * key and a cooldown sweep. Hidden until the run learns one.
 */
export class AbilitySlot {
  private root: Phaser.GameObjects.Container;
  private readonly sweep: Phaser.GameObjects.Graphics;
  private readonly icon: Phaser.GameObjects.Image;
  private readonly keyText: Phaser.GameObjects.Text;
  private readonly nameText: Phaser.GameObjects.Text;
  private ability: AbilityId | null = null;

  constructor(private readonly scene: Phaser.Scene) {
    const size = STYLE.size;
    this.root = scene.add.container(0, 0).setDepth(STYLE.depth).setScrollFactor(0).setVisible(false);
    const frame = scene.add.graphics();
    frame.fillStyle(STYLE.fill, 0.85).fillRect(-size / 2, -size / 2, size, size);
    frame.lineStyle(2, STYLE.frameColor, 0.95).strokeRect(-size / 2, -size / 2, size, size);
    drawCorners(frame, size + 10, size + 10, STYLE.frameColor, 8);
    this.icon = scene.add.image(0, 0, "__DEFAULT").setScale(2);
    this.sweep = scene.add.graphics();
    this.keyText = scene.add
      .text(size / 2 - 4, size / 2 - 2, "", { fontSize: "11px", color: STYLE.keyColor, fontFamily: HUD_FONT_FAMILY, fontStyle: "bold" })
      .setOrigin(1, 1);
    this.nameText = scene.add.text(0, size / 2 + 6, "", { fontSize: "11px", color: STYLE.nameColor, fontFamily: HUD_FONT_FAMILY }).setOrigin(0.5, 0);
    this.root.add([frame, this.icon, this.sweep, this.keyText, this.nameText]);
    this.layout();
  }

  layout(): void {
    this.root.setPosition(this.scene.scale.width / 2, this.scene.scale.height - STYLE.bottom);
  }

  setAbility(ability: AbilityId | null): void {
    this.ability = ability;
    this.root.setVisible(ability !== null);
    if (ability === null) return;
    const definition = ABILITIES[ability];
    this.icon.setTexture(talentIconKey(definition.icon));
    this.keyText.setText(keyCodeToLabel(getSettings().keybindings.secondary));
    this.nameText.setText(definition.name);
  }

  /** 0 ready, 1 just used: a dark sweep from the top that shrinks as it recharges. */
  setCooldown(fraction: number): void {
    if (this.ability === null) return;
    const size = STYLE.size;
    this.sweep.clear();
    if (fraction <= 0) {
      this.icon.setAlpha(1);
      return;
    }
    this.icon.setAlpha(0.6);
    this.sweep.fillStyle(STYLE.coolingColor, STYLE.coolingAlpha).fillRect(-size / 2 + 1, -size / 2 + 1, size - 2, (size - 2) * fraction);
  }

  setVisible(visible: boolean): void {
    this.root.setVisible(visible && this.ability !== null);
  }

  destroy(): void {
    this.root.destroy(true);
  }
}
