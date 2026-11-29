import type * as Phaser from "phaser";
import { EventBus } from "../EventBus";
import { HUD_FONT_FAMILY, HUD_STYLE, NEON } from "../config/ui";
import { bossFacesetKey, getBoss } from "../content/bosses";

const BAR_WIDTH = HUD_STYLE.boss.width;
const BAR_HEIGHT = HUD_STYLE.boss.height;

/** Boss name, faceset and HP bar at the bottom of the screen while a boss is alive. */
export class BossHealthBar {
  private objects: Phaser.GameObjects.GameObject[] = [];
  private fill: Phaser.GameObjects.Rectangle | null = null;
  private currentBossId: string | null = null;

  constructor(private readonly scene: Phaser.Scene) {
    EventBus.on("boss-health", this.onHealth);
    EventBus.on("boss-defeated", this.onDefeated);
  }

  private onHealth = (bossId: string, hp: number, maxHp: number): void => {
    if (this.currentBossId !== bossId) this.build(bossId);
    this.fill?.setSize(Math.max(0, Math.min(1, hp / Math.max(1, maxHp))) * BAR_WIDTH, BAR_HEIGHT);
  };

  private onDefeated = (): void => {
    this.clear();
  };

  private build(bossId: string): void {
    this.clear();
    const boss = getBoss(bossId);
    if (boss === undefined) return;
    this.currentBossId = bossId;
    const centerX = this.scene.scale.width / 2;
    const y = this.scene.scale.height - 40;
    const left = centerX - BAR_WIDTH / 2;
    const add = <T extends Phaser.GameObjects.GameObject>(object: T): T => {
      this.objects.push(object);
      return object;
    };
    const style = HUD_STYLE.boss;
    // Soft glow, dark frame, then the bar itself.
    add(this.scene.add.rectangle(centerX, y, BAR_WIDTH + 24, BAR_HEIGHT + 20, style.frameColor, 0.08).setDepth(150));
    add(this.scene.add.rectangle(centerX, y, BAR_WIDTH + 8, BAR_HEIGHT + 8, NEON.panelTop, 0.92).setStrokeStyle(1, style.frameColor, 0.8).setDepth(150));
    add(this.scene.add.rectangle(left, y, BAR_WIDTH, BAR_HEIGHT, style.trackColor, 1).setOrigin(0, 0.5).setDepth(151));
    this.fill = add(this.scene.add.rectangle(left, y, BAR_WIDTH, BAR_HEIGHT, style.fullColor, 1).setOrigin(0, 0.5).setDepth(152));
    // Bright top edge on the fill reads as a shine.
    add(this.scene.add.rectangle(left, y - BAR_HEIGHT / 2 + 1, BAR_WIDTH, 2, 0xffffff, 0.25).setOrigin(0, 0.5).setDepth(153));
    add(this.scene.add.rectangle(left - 26, y - 4, 36, 36, NEON.panelTop, 0.92).setStrokeStyle(1, style.frameColor, 0.8).setDepth(151));
    add(this.scene.add.image(left - 26, y - 4, bossFacesetKey(boss)).setDepth(152));
    add(
      this.scene.add
        .text(centerX, y - 22, boss.name.toUpperCase(), { fontSize: "14px", color: style.nameColor, fontFamily: HUD_FONT_FAMILY, fontStyle: "bold" })
        .setOrigin(0.5, 0.5)
        .setLetterSpacing(4)
        .setShadow(0, 0, style.nameColor, 10, true, true)
        .setDepth(152)
    );
  }

  private clear(): void {
    for (const object of this.objects) object.destroy();
    this.objects = [];
    this.fill = null;
    this.currentBossId = null;
  }

  destroy(): void {
    EventBus.removeListener("boss-health", this.onHealth);
    EventBus.removeListener("boss-defeated", this.onDefeated);
    this.clear();
  }
}
