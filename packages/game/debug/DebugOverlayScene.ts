import * as Phaser from "phaser";
import { DungeonScene } from "../scenes/DungeonScene";
import { RunState } from "../state/RunState";
import { AUGMENTS } from "../content/augments";
import { ITEM_BASES } from "../shared/loot/catalog";
import { BOSSES } from "../content/bosses";
import { ALL_ENEMY_PROFILES } from "../content/enemies";
import { DEBUG_OVERLAY_STYLE, HUD_FONT_FAMILY } from "../config/ui";
import { totalMedals } from "../shared/medals";

export const DEBUG_OVERLAY_KEY = "DebugOverlay";

interface DebugButton {
  readonly label: () => string;
  readonly run: (dungeon: DungeonScene) => void;
  readonly active?: (dungeon: DungeonScene) => boolean;
}

/** Cycles through a list (spawn targets, augments) with < and > buttons. */
class Cycler {
  private index = 0;

  constructor(private readonly items: readonly string[]) {}

  get current(): string {
    return this.items[this.index] ?? "";
  }

  step(delta: number): void {
    if (this.items.length === 0) return;
    this.index = (this.index + delta + this.items.length) % this.items.length;
  }
}

/**
 * Developer overlay, toggled with F9 during a run. Added to the game only in
 * development and e2e builds (see game/main.ts), so production players never
 * get it. Every command marks the run as a debug run (never submitted).
 */
export class DebugOverlayScene extends Phaser.Scene {
  private panel!: Phaser.GameObjects.Container;
  private readout!: Phaser.GameObjects.Text;
  private buttonTexts: Array<{ readonly text: Phaser.GameObjects.Text; readonly button: DebugButton }> = [];
  private readonly spawnTargets = new Cycler([...Object.keys(ALL_ENEMY_PROFILES), ...BOSSES.map((boss) => boss.id)]);
  private readonly augments = new Cycler(AUGMENTS.map((augment) => augment.id));
  private readonly items = new Cycler(ITEM_BASES.map((base) => base.id));

  constructor() {
    super({ key: DEBUG_OVERLAY_KEY, active: false });
  }

  create(): void {
    const style = DEBUG_OVERLAY_STYLE;
    this.panel = this.add.container(0, 0).setDepth(style.depth).setScrollFactor(0).setVisible(false);
    const left = style.x - style.width;

    this.readout = this.add.text(left + 10, style.y + 8, "", {
      fontFamily: HUD_FONT_FAMILY,
      fontSize: style.fontSize,
      color: style.textColor,
      lineSpacing: 2,
    });
    this.panel.add(this.readout);

    const buttons: DebugButton[] = [
      { label: () => "God mode", run: (dungeon) => dungeon.debugSetGodMode(!dungeon.debugInfo().godMode), active: (dungeon) => dungeon.debugInfo().godMode },
      {
        label: () => "One-hit kills",
        run: (dungeon) => dungeon.debugSetOneHitKills(!dungeon.debugInfo().oneHitKills),
        active: (dungeon) => dungeon.debugInfo().oneHitKills,
      },
      { label: () => "Hitboxes", run: (dungeon) => dungeon.debugTogglePhysicsDebug(), active: (dungeon) => dungeon.debugInfo().physicsDebug },
      { label: () => "Kill all enemies", run: (dungeon) => dungeon.debugKillAll() },
      { label: () => "+100 gold", run: (dungeon) => dungeon.debugGrantGold(100) },
      { label: () => "+1 level of XP", run: (dungeon) => dungeon.debugGrantXp(RunState.get().getXpToNextLevel()) },
      { label: () => "+1 talent point", run: (dungeon) => dungeon.debugGrantTalentPoints(1) },
      { label: () => `<  augment: ${this.augments.current}`, run: () => this.augments.step(-1) },
      { label: () => ">  next augment", run: () => this.augments.step(1) },
      { label: () => "   grant augment", run: (dungeon) => dungeon.debugGrantAugment(this.augments.current) },
      { label: () => `<  item: ${this.items.current}`, run: () => this.items.step(-1) },
      { label: () => ">  next item", run: () => this.items.step(1) },
      { label: () => "   equip (legendary, this run)", run: (dungeon) => dungeon.debugEquipItem(this.items.current) },
      { label: () => `<  spawn: ${this.spawnTargets.current}`, run: () => this.spawnTargets.step(-1) },
      { label: () => ">  next target", run: () => this.spawnTargets.step(1) },
      { label: () => "   spawn it", run: (dungeon) => void dungeon.debugSpawn(this.spawnTargets.current) },
      { label: () => "Next floor", run: (dungeon) => dungeon.debugJumpToFloor(RunState.get().getFloor() + 1) },
      {
        label: () => "Restart with seed...",
        run: (dungeon) => {
          const seed = window.prompt("Seed for a new offline run", RunState.get().seed);
          if (seed !== null && seed.trim() !== "") dungeon.debugRestartWithSeed(seed.trim());
        },
      },
      { label: () => "Kill player", run: (dungeon) => dungeon.debugKillPlayer() },
    ];

    const buttonsTop = style.y + 8 + style.lineHeight * 7;
    buttons.forEach((button, index) => {
      const text = this.add
        .text(left + 10, buttonsTop + index * style.lineHeight, "", {
          fontFamily: HUD_FONT_FAMILY,
          fontSize: style.fontSize,
          color: style.buttonColor,
        })
        .setInteractive({ useHandCursor: true })
        .on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
          const dungeon = this.activeDungeon();
          if (dungeon !== null) button.run(dungeon);
        });
      this.buttonTexts.push({ text, button });
      this.panel.add(text);
    });

    const height = buttonsTop + buttons.length * style.lineHeight + 8 - style.y;
    const background = this.add
      .rectangle(left, style.y, style.width, height, style.background, style.backgroundAlpha)
      .setOrigin(0, 0);
    this.panel.addAt(background, 0);

    this.input.keyboard?.on(`keydown-${style.toggleKey}`, () => this.panel.setVisible(!this.panel.visible));
  }

  private activeDungeon(): DungeonScene | null {
    const scene = this.scene.get("DungeonScene");
    return scene instanceof DungeonScene && scene.scene.isActive() ? scene : null;
  }

  override update(): void {
    if (!this.panel.visible) return;
    const dungeon = this.activeDungeon();
    const fps = Math.round(this.game.loop.actualFps);
    if (dungeon === null) {
      this.readout.setText([`FPS ${fps}`, "No run in progress", "", "", "", "", "F9 to hide"]);
    } else {
      const run = RunState.get();
      const info = dungeon.debugInfo();
      this.readout.setText([
        `FPS ${fps}  entities ${info.entities}  enemies ${info.enemies}`,
        `seed ${run.seed}`,
        `floor ${run.getFloor()}  room ${run.getCurrentRoomId()}`,
        `HP ${run.getHealth()}/${run.getMaxHealth()}  gold ${run.getGold()}  lvl ${run.getLevel()}`,
        `talent pts ${run.getTalentPoints()}  augments ${run.getAugments().size}  medals ${totalMedals(run.getMedals())}`,
        run.isDebugRun() ? "debug run: will not be submitted" : "clean run",
        "F9 to hide",
      ]);
    }
    const style = DEBUG_OVERLAY_STYLE;
    for (const { text, button } of this.buttonTexts) {
      const isActive = dungeon !== null && button.active !== undefined && button.active(dungeon);
      const prefix = button.active === undefined ? "" : isActive ? "[x] " : "[ ] ";
      text.setText(`${prefix}${button.label()}`);
      text.setColor(isActive ? style.buttonActiveColor : style.buttonColor);
      text.setAlpha(dungeon === null ? 0.4 : 1);
    }
  }
}
