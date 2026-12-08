import * as Phaser from "phaser";
import { Enemy } from "./Enemy";
import { BossBrain, type BossPattern } from "../combat/BossBrain";
import { isCombatScene, type CombatScene } from "../combat/CombatScene";
import { bossTextureKey, type BossDefinition } from "../content/bosses";
import { ENEMY_PROJECTILE_TEXTURE } from "../content/enemies/monsters";
import type { EnemyProfile } from "../content/types";
import { TelegraphMarker } from "./TelegraphMarker";
import { volleyOffsets, wallOffsets } from "../combat/Volley";
import { bossPhasesAtFloor } from "../config/scaling";
import { RunState } from "../state/RunState";

/** Adapts a boss definition to the EnemyProfile shape the shared combat code expects. */
function bossProfile(boss: BossDefinition): EnemyProfile {
  return {
    id: boss.id,
    displayName: boss.name,
    textureKey: bossTextureKey(boss, "idle"),
    assetPath: boss.assetPath,
    frameConfig: { width: boss.idle.frameWidth, height: boss.idle.frameHeight },
    stats: { baseHp: boss.baseHp, speed: boss.speed, damage: boss.contactDamage, points: boss.points },
    archetype: "tank",
    attack: { range: 0, windupMs: 0, activeMs: 0, recoverMs: 0, cooldownMs: 0 },
    noticeRange: 10_000,
    knockbackResistance: 1,
    xp: boss.xp,
    goldDrop: { min: 20, max: 35 },
    souls: boss.souls,
  };
}

/** A multi-phase boss driven by BossBrain. */
export class Boss extends Enemy {
  readonly definition: BossDefinition;
  private readonly brain: BossBrain;
  private targetX = 0;
  private targetY = 0;
  private aimAngle = 0;
  private volleysFired = 0;
  private nextSpiralShotAt = 0;
  private spiralAngle = 0;
  /** Set while a dash with an end slash is underway; the slash fires when it stops. */
  private pendingEndSlash: { readonly count: number; readonly speed: number; readonly damage: number } | null = null;
  private readonly marker = new TelegraphMarker(this);

  constructor(scene: CombatScene, x: number, y: number, boss: BossDefinition, hp: number) {
    super(scene, x, y, bossProfile(boss), hp);
    this.definition = boss;
    this.rank = "boss";
    this.brain = new BossBrain(bossPhasesAtFloor(boss.phases, RunState.get().getFloor()));
    this.setDisplaySize(boss.idle.frameWidth * boss.displayScale, boss.idle.frameHeight * boss.displayScale);
    if (this.body instanceof Phaser.Physics.Arcade.Body) {
      this.body.setSize(boss.idle.frameWidth * 0.6, boss.idle.frameHeight * 0.6);
      this.body.setImmovable(true);
    }
    const idleKey = `${bossTextureKey(boss, "idle")}-loop`;
    if (scene.anims.exists(idleKey)) this.anims.play(idleKey, true);
  }

  hpFraction(): number {
    return this.currentHp / Math.max(1, this.maxHp);
  }

  override shiftTime(ms: number): void {
    super.shiftTime(ms);
    this.brain.shiftTime(ms);
    this.nextSpiralShotAt += ms;
  }

  preUpdate(time: number, delta: number): void {
    const scene = this.scene;
    // Frozen (pause, talents): no attacks and no animation until the game resumes.
    if (isCombatScene(scene) && scene.isGameplayFrozen()) return;
    super.preUpdate(time, delta);
    if (!this.active) return;
    if (!isCombatScene(scene) || !scene.player.active) return;
    const player = scene.player;

    const output = this.brain.update(time, this.hpFraction());
    if (output.enteredPhase !== null && output.enteredPhase > 0) {
      const summon = this.brain.phase.onEnterSummon;
      if (summon !== undefined) scene.summonEnemies(this, summon.enemyId, summon.count);
      scene.cameras.main.flash(200, 255, 80, 80);
    }

    const pattern = output.pattern;
    switch (output.state) {
      case "rest": {
        this.marker.hide();
        const angle = Phaser.Math.Angle.Between(this.x, this.y, player.x, player.y);
        const speed = this.speed * this.brain.phase.moveSpeedMultiplier * this.statuses.speedMultiplier();
        this.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
        this.playLoop(Math.abs(this.body?.velocity.x ?? 0) + Math.abs(this.body?.velocity.y ?? 0) > 1 ? "walk" : "idle");
        return;
      }
      case "telegraph":
        this.setVelocity(0, 0);
        this.marker.show();
        this.marker.follow();
        if (output.telegraphStarted && pattern !== null) this.beginTelegraph(scene, pattern);
        return;
      case "active":
        this.marker.hide();
        if (pattern !== null) this.runPattern(scene, pattern, time, output.activeStarted);
        return;
      case "recover":
        this.setVelocity(0, 0);
        this.releaseEndSlash(scene);
        return;
      default: {
        const exhaustiveCheck: never = output.state;
        throw new Error(`Unhandled boss state: ${String(exhaustiveCheck)}`);
      }
    }
  }

  private beginTelegraph(scene: CombatScene, pattern: BossPattern): void {
    const player = scene.player;
    this.targetX = player.x;
    this.targetY = player.y;
    this.aimAngle = Phaser.Math.Angle.Between(this.x, this.y, player.x, player.y);
    this.volleysFired = 0;
    this.spiralAngle = this.aimAngle;
    this.pendingEndSlash = null;
    if (pattern.kind === "slam") scene.telegraphCircle(this.targetX, this.targetY, pattern.radius, pattern.windupMs);
    if (pattern.kind === "dash") {
      const length = pattern.speed * (pattern.activeMs / 1000);
      scene.telegraphLine(this.x, this.y, this.aimAngle, length, pattern.windupMs);
      this.pendingEndSlash = pattern.endSlash ?? null;
    }
  }

  private runPattern(scene: CombatScene, pattern: BossPattern, time: number, justStarted: boolean): void {
    switch (pattern.kind) {
      case "slam":
        if (justStarted) {
          // Leap onto the marked spot, then land.
          this.setVelocity(0, 0);
          scene.tweens.add({
            targets: this,
            x: this.targetX,
            y: this.targetY,
            duration: pattern.activeMs,
            ease: "Quad.easeIn",
            onComplete: () => {
              if (!this.active) return;
              scene.damagePlayerInRadius(this.targetX, this.targetY, pattern.radius, pattern.damage, this.definition.id);
              scene.cameras.main.shake(120, 0.006);
            },
          });
        }
        return;
      case "dash":
        this.setVelocity(Math.cos(this.aimAngle) * pattern.speed, Math.sin(this.aimAngle) * pattern.speed);
        return;
      case "wave": {
        this.setVelocity(0, 0);
        const due = Math.min(pattern.waves, 1 + Math.floor((this.brain.elapsedInState(time) / Math.max(1, pattern.activeMs)) * pattern.waves));
        while (this.volleysFired < due) {
          // Each wall moves its gap, so the player has to read every one.
          const gapStart = (this.volleysFired * 3 + 1) % pattern.width;
          this.volleysFired += 1;
          const aim = Phaser.Math.Angle.Between(this.x, this.y, scene.player.x, scene.player.y);
          const sidewaysX = -Math.sin(aim);
          const sidewaysY = Math.cos(aim);
          for (const offset of wallOffsets(pattern.width, pattern.spacing, pattern.gap, gapStart)) {
            scene.fireEnemyProjectile(
              this,
              aim,
              { textureKey: ENEMY_PROJECTILE_TEXTURE, speed: pattern.speed, damage: pattern.damage, count: 1, spread: 0 },
              { x: this.x + sidewaysX * offset, y: this.y + sidewaysY * offset }
            );
          }
        }
        return;
      }
      case "fan": {
        this.setVelocity(0, 0);
        const due = Math.min(
          pattern.volleys,
          1 + Math.floor((this.brain.elapsedInState(time) / Math.max(1, pattern.activeMs)) * pattern.volleys)
        );
        while (this.volleysFired < due) {
          this.volleysFired += 1;
          const aim = Phaser.Math.Angle.Between(this.x, this.y, scene.player.x, scene.player.y);
          for (const offset of volleyOffsets(pattern.count, pattern.spread, this.volleysFired * 0.3)) {
            scene.fireEnemyProjectile(this, aim + offset, {
              textureKey: ENEMY_PROJECTILE_TEXTURE,
              speed: pattern.speed,
              damage: pattern.damage,
              count: 1,
              spread: 0,
            });
          }
        }
        return;
      }
      case "spiral":
        this.setVelocity(0, 0);
        if (justStarted) this.nextSpiralShotAt = time;
        while (time >= this.nextSpiralShotAt) {
          this.nextSpiralShotAt += pattern.fireEveryMs;
          this.spiralAngle += (pattern.turnRate * pattern.fireEveryMs) / 1000;
          for (let arm = 0; arm < pattern.arms; arm += 1) {
            scene.fireEnemyProjectile(this, this.spiralAngle + (arm / pattern.arms) * Math.PI * 2, {
              textureKey: ENEMY_PROJECTILE_TEXTURE,
              speed: pattern.speed,
              damage: pattern.damage,
              count: 1,
              spread: 0,
            });
          }
        }
        return;
      case "summon":
        this.setVelocity(0, 0);
        if (justStarted) scene.summonEnemies(this, pattern.enemyId, pattern.count);
        return;
      default: {
        const exhaustiveCheck: never = pattern;
        throw new Error(`Unhandled boss pattern: ${JSON.stringify(exhaustiveCheck)}`);
      }
    }
  }

  /** Fire the ring of slashes a dash ends with, once. */
  private releaseEndSlash(scene: CombatScene): void {
    const slash = this.pendingEndSlash;
    if (slash === null) return;
    this.pendingEndSlash = null;
    for (const offset of volleyOffsets(slash.count, Math.PI * 2, this.aimAngle)) {
      scene.fireEnemyProjectile(this, offset, { textureKey: ENEMY_PROJECTILE_TEXTURE, speed: slash.speed, damage: slash.damage, count: 1, spread: 0 });
    }
    scene.cameras.main.shake(90, 0.004);
  }

  destroy(fromScene?: boolean): void {
    this.marker.hide();
    super.destroy(fromScene);
  }

  private playLoop(sheet: "idle" | "walk"): void {
    const key = `${bossTextureKey(this.definition, sheet === "walk" && this.definition.walk ? "walk" : "idle")}-loop`;
    if (this.scene.anims.exists(key) && this.anims.currentAnim?.key !== key) this.anims.play(key, true);
    this.setFlipX((this.body?.velocity.x ?? 0) < 0);
  }
}
