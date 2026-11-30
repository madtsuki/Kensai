import * as Phaser from "phaser";
import { Cooldown } from "../core/time";
import { MeleeCombo, type ComboStep } from "../combat/MeleeCombo";
import { COMBAT_TUNING } from "../config/gameplay";
import type { StatBlock } from "../core/stats";
import type { AttackStyle } from "../content/types";

/** One frame of player intent, built by the scene from keyboard/mouse (and later gamepad/touch). */
export interface PlayerInput {
  readonly moveX: number;
  readonly moveY: number;
  readonly attack: boolean;
  readonly secondary: boolean;
  readonly dodge: boolean;
  /** Aim direction in radians; null means "use facing". */
  readonly aimAngle: number | null;
}

export type PlayerAction =
  | { readonly kind: "melee"; readonly step: ComboStep; readonly angle: number }
  | { readonly kind: "ranged"; readonly angle: number }
  | { readonly kind: "dodge"; readonly angle: number }
  /** The learned capstone ability, on the secondary button. */
  | { readonly kind: "ability"; readonly angle: number };

type Direction = "up" | "down" | "left" | "right";

function directionFor(vectorX: number, vectorY: number): Direction {
  if (Math.abs(vectorY) >= Math.abs(vectorX)) return vectorY < 0 ? "up" : "down";
  return vectorX < 0 ? "left" : "right";
}

/**
 * The player character: movement, facing, dodge roll with i-frames, and the hero's
 * one attack (melee combo, or a throw on the ranged cooldown), plus the capstone
 * ability on the secondary button once learned. Damage and hit resolution live in the scene.
 */
export class Player extends Phaser.Physics.Arcade.Sprite {
  /** Facing angle in radians (last movement or aim direction). */
  facing = Math.PI / 2;
  private readonly combo = new MeleeCombo();
  private readonly rangedCooldown = new Cooldown(350);
  private readonly dodgeCooldown = new Cooldown(900);
  /** Null until the run learns its capstone ability. */
  private abilityCooldown: Cooldown | null = null;
  private dodgingUntil = 0;
  private dodgeAngle = 0;
  /** Speed of the current dash; null for a dodge roll (which follows move speed). */
  private dashSpeed: number | null = null;
  private invulnerableUntil = 0;
  private lockedUntil = 0;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    private readonly animationPrefix: string,
    /** The hero's one attack: the attack button swings or throws. */
    private readonly attackStyle: AttackStyle
  ) {
    super(scene, x, y, `${animationPrefix}-idle`, 0);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setDisplaySize(32, 32);
    this.setCollideWorldBounds(true);
    this.setDepth(10);
    if (this.body instanceof Phaser.Physics.Arcade.Body) {
      // Feet-sized hitbox, centred on the 16px source frame.
      this.body.setSize(10, 10);
      this.body.setOffset(3, 5);
    }
  }

  isDodging(now: number): boolean {
    return now < this.dodgingUntil;
  }

  isInvulnerable(now: number): boolean {
    return now < this.invulnerableUntil;
  }

  grantInvulnerability(now: number, durationMs: number): void {
    this.invulnerableUntil = Math.max(this.invulnerableUntil, now + durationMs);
  }

  /** 0 when ready, 1 right after use. For HUD cooldown indicators; `ability` is null until one is learned. */
  cooldowns(now: number): { readonly dodge: number; readonly ranged: number; readonly ability: number | null } {
    return {
      dodge: this.dodgeCooldown.remainingFraction(now),
      ranged: this.rangedCooldown.remainingFraction(now),
      ability: this.abilityCooldown?.remainingFraction(now) ?? null,
    };
  }

  /** Put an ability on the secondary button (null: none). Ready to use right away. */
  setAbilityCooldown(durationMs: number | null): void {
    this.abilityCooldown = durationMs === null ? null : new Cooldown(durationMs);
  }

  /** A fixed-direction burst with i-frames (Ground Slam's leap). Other input waits until it ends. */
  dash(now: number, angle: number, durationMs: number, speed: number): void {
    this.dodgeAngle = angle;
    this.dodgingUntil = now + durationMs;
    this.dashSpeed = speed;
    this.grantInvulnerability(now, durationMs);
    this.combo.reset();
  }

  /** Make the ranged throw available immediately (Reflex talent). */
  resetRangedCooldown(): void {
    this.rangedCooldown.reset();
  }

  resetCombat(): void {
    this.combo.reset();
    this.rangedCooldown.reset();
    this.dodgeCooldown.reset();
    this.abilityCooldown?.reset();
    this.dodgingUntil = 0;
    this.dashSpeed = null;
    this.invulnerableUntil = 0;
    this.lockedUntil = 0;
  }

  /** Apply one frame of input. Returns the actions the scene must resolve. */
  step(now: number, input: PlayerInput, stats: StatBlock): PlayerAction[] {
    const actions: PlayerAction[] = [];
    this.rangedCooldown.setDuration(stats.rangedCooldown);
    this.dodgeCooldown.setDuration(stats.dodgeCooldown);

    const moving = input.moveX !== 0 || input.moveY !== 0;
    const moveAngle = Math.atan2(input.moveY, input.moveX);
    if (moving) this.facing = moveAngle;
    const aim = input.aimAngle ?? this.facing;

    // Dodge roll: fixed-direction burst with i-frames; ignores other input while active.
    if (this.isDodging(now)) {
      const speed = this.dashSpeed ?? stats.moveSpeed * COMBAT_TUNING.dodgeSpeedMultiplier;
      this.setVelocity(Math.cos(this.dodgeAngle) * speed, Math.sin(this.dodgeAngle) * speed);
      this.setAlpha(0.6);
      return actions;
    }

    if (input.dodge && this.dodgeCooldown.trigger(now)) {
      this.dodgeAngle = moving ? moveAngle : this.facing;
      this.dodgingUntil = now + COMBAT_TUNING.dodgeDurationMs;
      this.dashSpeed = null;
      this.grantInvulnerability(now, COMBAT_TUNING.dodgeInvulnerabilityMs);
      this.combo.reset();
      actions.push({ kind: "dodge", angle: this.dodgeAngle });
      return actions;
    }

    if (input.attack) {
      switch (this.attackStyle) {
        case "melee": {
          const step = this.combo.trySwing(now, stats.attackSpeed);
          if (step !== null) {
            this.facing = aim;
            // Brief root during the swing so hits feel weighty.
            this.lockedUntil = now + 90;
            actions.push({ kind: "melee", step, angle: aim });
            this.playOnce(`${this.animationPrefix}-attack`);
          }
          break;
        }
        case "ranged":
          if (this.rangedCooldown.trigger(now)) {
            this.facing = aim;
            actions.push({ kind: "ranged", angle: aim });
          }
          break;
        default: {
          const exhaustiveCheck: never = this.attackStyle;
          throw new Error(`Unhandled attack style: ${String(exhaustiveCheck)}`);
        }
      }
    }

    if (input.secondary && this.abilityCooldown?.trigger(now) === true) {
      this.facing = aim;
      actions.push({ kind: "ability", angle: aim });
    }

    const rooted = now < this.lockedUntil;
    if (moving && !rooted) {
      const length = Math.hypot(input.moveX, input.moveY);
      this.setVelocity((input.moveX / length) * stats.moveSpeed, (input.moveY / length) * stats.moveSpeed);
    } else {
      this.setVelocity(0, 0);
    }

    this.updateAnimation(moving && !rooted);
    this.updateAlpha(now);
    return actions;
  }

  private playOnce(key: string): void {
    if (this.scene.anims.exists(key)) this.anims.play(key, false);
  }

  private updateAnimation(moving: boolean): void {
    const current = this.anims.currentAnim?.key;
    if (current === `${this.animationPrefix}-attack` && this.anims.isPlaying) return;
    const direction = directionFor(Math.cos(this.facing), Math.sin(this.facing));
    const key = `${this.animationPrefix}-${moving ? "walk" : "idle"}-${direction}`;
    if (this.scene.anims.exists(key) && current !== key) this.anims.play(key, true);
  }

  private updateAlpha(now: number): void {
    if (this.isInvulnerable(now)) {
      this.setAlpha(Math.sin(now * 0.03) > 0 ? 1 : 0.4);
    } else {
      this.setAlpha(1);
    }
  }
}
