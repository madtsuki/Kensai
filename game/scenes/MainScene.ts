import * as Phaser from "phaser";
import type {} from "../phaserExtensions";
import { EventBus } from "../EventBus";
import { RunState } from "../state/RunState";
import { ApiService } from "../services/ApiService";
import type { MainSceneData } from "./startRun";
import { COMBAT_TUNING, PLAYER_INVINCIBILITY_MS, PROJECTILE_SPEED } from "../config/gameplay";
import { ENEMY_SPAWN_INTERVAL_MS } from "../shared/scoring";
import { getEnemyHpForRound, getSpawnCountForRound } from "../config/rounds";
import { getHeroProfile, PLAYER_CHARACTER_ID, DEFAULT_HERO_PROFILE } from "../content/heroes";
import { ALL_ENEMY_PROFILES } from "../content/enemies";
import { pickWeightedMonster } from "../content/enemies/spawn";
import type { EnemyProjectileConfig, HeroProfile } from "../content/types";
import { Enemy } from "../entities/Enemy";
import { Monster } from "../entities/Monster";
import { Player, type PlayerAction, type PlayerInput } from "../entities/Player";
import { Projectile, ProjectilePool } from "../entities/Projectile";
import type { CombatScene } from "../combat/CombatScene";
import { rollDamage } from "../combat/Damage";
import { isInArc, knockbackVelocity } from "../combat/Hitbox";
import { Feedback } from "../combat/Feedback";
import type { ComboStep } from "../combat/MeleeCombo";
import { DamageNumbers } from "../ui/DamageNumbers";
import { getSettings, type GameSettings } from "@/lib/settings";
import { getAudioManager } from "../services/AudioManager";

type HitSource = "melee" | "ranged";

interface InputKeys {
  readonly up: Phaser.Input.Keyboard.Key;
  readonly down: Phaser.Input.Keyboard.Key;
  readonly left: Phaser.Input.Keyboard.Key;
  readonly right: Phaser.Input.Keyboard.Key;
  readonly attack: Phaser.Input.Keyboard.Key;
  readonly secondary: Phaser.Input.Keyboard.Key;
  readonly dodge: Phaser.Input.Keyboard.Key;
  readonly pause: Phaser.Input.Keyboard.Key;
}

/** Physics overlap callbacks hand us bodies, tiles or game objects; unwrap to the game object. */
function toGameObject(
  value:
    | Phaser.Types.Physics.Arcade.GameObjectWithBody
    | Phaser.Physics.Arcade.Body
    | Phaser.Physics.Arcade.StaticBody
    | Phaser.Tilemaps.Tile
): unknown {
  if (value instanceof Phaser.Physics.Arcade.Body || value instanceof Phaser.Physics.Arcade.StaticBody) {
    return value.gameObject;
  }
  return value;
}

export class MainScene extends Phaser.Scene implements CombatScene {
  private map!: Phaser.Tilemaps.Tilemap;
  /** Exposed for Monster AI (CombatScene). */
  player!: Player;
  private heroProfile: HeroProfile = DEFAULT_HERO_PROFILE;
  private playerProjectiles!: ProjectilePool;
  private enemyProjectiles!: ProjectilePool;
  private enemies!: Phaser.Physics.Arcade.Group;
  private keys!: InputKeys;
  private settings!: GameSettings;
  private feedback!: Feedback;
  private damageNumbers!: DamageNumbers;
  private pointerAttackQueued = false;
  private pointerSecondaryQueued = false;
  private gameOverTriggered = false;
  private roundOverlayVisible = false;
  private paused = false;
  private sessionId: string | null = null;

  constructor() {
    super({ key: "MainScene" });
  }

  init(data: Partial<MainSceneData>) {
    this.sessionId = data.sessionId ?? null;
  }

  /** Phaser never calls a `shutdown()` method; cleanup is bound to the SHUTDOWN event in create(). */
  private cleanup(): void {
    this.scene.stop("UIScene");
    EventBus.removeListener("round-continue", this.onRoundContinue);
    EventBus.removeListener("pause-resume", this.onPauseResume);
    EventBus.removeListener("pause-quit", this.onPauseQuit);
    this.feedback.destroy();
    this.damageNumbers.destroy();
  }

  create() {
    this.cameras.main.setBackgroundColor("#0a0a0f");
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());

    // Reset scene state (persists across retry when Phaser reuses the scene instance)
    this.gameOverTriggered = false;
    this.roundOverlayVisible = false;
    this.paused = false;
    this.pointerAttackQueued = false;
    this.pointerSecondaryQueued = false;

    this.settings = getSettings();
    this.setupInput();

    this.heroProfile = getHeroProfile(PLAYER_CHARACTER_ID) ?? DEFAULT_HERO_PROFILE;
    RunState.start({ hero: this.heroProfile, sessionId: this.sessionId });

    this.map = this.make.tilemap({ key: "map" });
    const tileset = this.map.addTilesetImage("TilesetField", "TilesetField");
    if (!tileset) {
      throw new Error("Failed to add TilesetField tileset");
    }
    this.map.createLayer("Tile Layer 1", tileset, 0, 0)?.setScrollFactor(1);

    const mapWidthPx = this.map.widthInPixels;
    const mapHeightPx = this.map.heightInPixels;
    this.physics.world.setBounds(0, 0, mapWidthPx, mapHeightPx);

    this.player = new Player(this, mapWidthPx / 2, mapHeightPx / 2, "player");
    this.cameras.main.setBounds(0, 0, mapWidthPx, mapHeightPx);
    this.cameras.main.startFollow(this.player, true, 0.08, 0.08);

    this.feedback = new Feedback(this);
    this.damageNumbers = new DamageNumbers(this);
    this.playerProjectiles = new ProjectilePool(this, "player", COMBAT_TUNING.playerProjectilePoolSize);
    this.enemyProjectiles = new ProjectilePool(this, "enemy", COMBAT_TUNING.enemyProjectilePoolSize);

    // Enemies group (Monster entities use preUpdate for AI)
    this.enemies = this.physics.add.group({ runChildUpdate: false });

    this.physics.add.overlap(this.playerProjectiles.group, this.enemies, (projectileBody, enemyBody) =>
      this.onPlayerProjectileHit(projectileBody, enemyBody)
    );
    // Sprite-vs-group overlaps always call back with (sprite, groupMember), whatever the argument order.
    this.physics.add.overlap(this.player, this.enemies, (...bodies) => this.onEnemyContact(bodies[1]));
    this.physics.add.overlap(this.player, this.enemyProjectiles.group, (...bodies) =>
      this.onEnemyProjectileHit(bodies[1])
    );

    this.scene.launch("UIScene");
    EventBus.on("round-continue", this.onRoundContinue);
    EventBus.on("pause-resume", this.onPauseResume);
    EventBus.on("pause-quit", this.onPauseQuit);

    getAudioManager(this)?.stopMusic();
    getAudioManager(this)?.playMusic("combat");

    this.startEnemySpawn();

    EventBus.emit("current-scene-ready", this);
  }

  private setupInput(): void {
    const keyboard = this.input.keyboard;
    if (keyboard === null) throw new Error("Keyboard input is required");
    const bindings = this.settings.keybindings;
    this.keys = {
      up: keyboard.addKey(bindings.moveUp),
      down: keyboard.addKey(bindings.moveDown),
      left: keyboard.addKey(bindings.moveLeft),
      right: keyboard.addKey(bindings.moveRight),
      attack: keyboard.addKey(bindings.attack),
      secondary: keyboard.addKey(bindings.secondary),
      dodge: keyboard.addKey(bindings.dodge),
      pause: keyboard.addKey(bindings.pause),
    };

    // Right click throws in aim mode; don't open the browser menu over the canvas.
    this.input.mouse?.disableContextMenu();
    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      if (this.roundOverlayVisible) return;
      if (this.settings.aimMode === "aim") {
        if (pointer.rightButtonDown()) this.pointerSecondaryQueued = true;
        else if (pointer.leftButtonDown()) this.pointerAttackQueued = true;
      }
      // Focus canvas on click so keyboard input works reliably
      this.scale.canvas?.setAttribute("tabindex", "0");
      this.scale.canvas?.focus();
    });
  }

  private readInput(): PlayerInput {
    let moveX = 0;
    let moveY = 0;
    if (this.keys.left.isDown) moveX -= 1;
    if (this.keys.right.isDown) moveX += 1;
    if (this.keys.up.isDown) moveY -= 1;
    if (this.keys.down.isDown) moveY += 1;

    let aimAngle: number | null = null;
    if (this.settings.aimMode === "aim") {
      const pointer = this.input.activePointer;
      pointer.updateWorldPoint(this.cameras.main);
      if (Number.isFinite(pointer.worldX) && Number.isFinite(pointer.worldY)) {
        aimAngle = Phaser.Math.Angle.Between(this.player.x, this.player.y, pointer.worldX, pointer.worldY);
      }
    }

    const input: PlayerInput = {
      moveX,
      moveY,
      attack: this.keys.attack.isDown || this.pointerAttackQueued,
      secondary: this.keys.secondary.isDown || this.pointerSecondaryQueued,
      dodge: Phaser.Input.Keyboard.JustDown(this.keys.dodge),
      aimAngle,
    };
    this.pointerAttackQueued = false;
    this.pointerSecondaryQueued = false;
    return input;
  }

  // ---- Player actions ------------------------------------------------------

  private resolveAction(action: PlayerAction): void {
    switch (action.kind) {
      case "melee":
        this.performMelee(action.step, action.angle);
        return;
      case "ranged":
        this.performRanged(action.angle);
        return;
      case "dodge":
        getAudioManager(this)?.playSfx("dodge");
        RunState.get().hooks.emit("onDodge", { x: this.player.x, y: this.player.y });
        return;
      default: {
        const exhaustiveCheck: never = action;
        throw new Error(`Unhandled player action: ${JSON.stringify(exhaustiveCheck)}`);
      }
    }
  }

  private performMelee(step: ComboStep, angle: number): void {
    getAudioManager(this)?.playSfx(step.index === 2 ? "slashHeavy" : "slash");
    const reach = step.radius * 0.55;
    const fx = this.add
      .sprite(this.player.x + Math.cos(angle) * reach, this.player.y + Math.sin(angle) * reach, step.fxKey, 0)
      .setRotation(angle)
      .setDepth(12)
      .setScale(step.radius / 24);
    fx.play(`${step.fxKey}-play`);
    fx.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => fx.destroy());

    const hitbox = { origin: { x: this.player.x, y: this.player.y }, facing: angle, arc: step.arc, radius: step.radius };
    const base = RunState.get().getStat("meleeDamage") * step.damageMultiplier;
    for (const child of [...this.enemies.getChildren()]) {
      if (!(child instanceof Enemy) || !child.active) continue;
      if (isInArc(hitbox, child, child.displayWidth / 3)) {
        this.damageEnemy(child, base, "melee", step.knockback, hitbox.origin);
      }
    }
  }

  private performRanged(angle: number): void {
    getAudioManager(this)?.playSfx("shoot");
    const runState = RunState.get();
    const combatRng = runState.rng.stream("combat");
    const fire = (shotAngle: number) => {
      this.playerProjectiles.fire({
        x: this.player.x + Math.cos(shotAngle) * 14,
        y: this.player.y + Math.sin(shotAngle) * 14,
        angle: shotAngle,
        speed: PROJECTILE_SPEED,
        damage: runState.getStat("rangedDamage"),
        textureKey: runState.getProjectileTextureKey(),
        lifetimeMs: COMBAT_TUNING.rangedProjectileLifetimeMs,
        now: this.time.now,
      });
    };

    // Triple Shot: chance to fire 3 projectiles (aimed, -15°, +15°)
    if (combatRng.chance(runState.getStat("tripleShotChance"))) {
      const spread = Phaser.Math.DegToRad(15);
      fire(angle - spread);
      fire(angle);
      fire(angle + spread);
    } else {
      fire(angle);
    }

    // Omnidirectional Burst: chance to add 8 projectiles in a circle
    if (combatRng.chance(runState.getStat("burstShotChance"))) {
      const burstCount = 8;
      for (let index = 0; index < burstCount; index += 1) {
        fire((index / burstCount) * Math.PI * 2);
      }
    }
  }

  // ---- Damage --------------------------------------------------------------

  private damageEnemy(
    enemy: Enemy,
    baseDamage: number,
    source: HitSource,
    knockback: number,
    origin: { readonly x: number; readonly y: number }
  ): void {
    const runState = RunState.get();
    const stats = runState.getStats();
    const roll = rollDamage(baseDamage, stats, runState.rng.stream("combat"));
    const now = this.time.now;

    enemy.takeDamage(roll.amount);
    const push = knockbackVelocity(origin, enemy, knockback);
    enemy.applyKnockback(push.x, push.y, now, COMBAT_TUNING.enemyKnockbackMs);
    if (enemy instanceof Monster) enemy.alert(now);

    this.feedback.flash(enemy);
    this.damageNumbers.show(enemy.x, enemy.y - enemy.displayHeight / 2, roll.amount, roll.isCrit ? "crit" : "normal");
    this.feedback.hitStop(roll.isCrit ? COMBAT_TUNING.critHitStopMs : COMBAT_TUNING.hitStopMs);
    if (roll.isCrit) {
      this.feedback.shake(COMBAT_TUNING.shakeOnCrit.durationMs, COMBAT_TUNING.shakeOnCrit.intensity);
    }
    getAudioManager(this)?.playSfx(roll.isCrit ? "critHit" : "hit");

    runState.incrementCounter("damageDealt", roll.amount);
    runState.hooks.emit("onHit", {
      targetId: enemy.enemyId,
      damage: roll.amount,
      isCrit: roll.isCrit,
      source,
      x: enemy.x,
      y: enemy.y,
    });

    if (enemy.isDead()) this.killEnemy(enemy);
  }

  private killEnemy(enemy: Enemy): void {
    const runState = RunState.get();
    getAudioManager(this)?.playSfx("enemyDeath");

    // Disable the body right away so it can't deal or take more damage; fade the sprite out.
    enemy.disableBody(true, false);
    this.enemies.remove(enemy);
    this.tweens.add({
      targets: enemy,
      alpha: 0,
      scale: enemy.scale * 1.4,
      duration: 180,
      onComplete: () => enemy.destroy(),
    });

    const lootRng = runState.rng.stream("loot");
    runState.addGold(lootRng.int(enemy.profile.goldDrop.min, enemy.profile.goldDrop.max));
    runState.addScore(enemy.getPoints());
    runState.incrementCounter("kills", 1);
    runState.incrementRoundKill();
    runState.hooks.emit("onKill", { targetId: enemy.enemyId, enemyId: enemy.profile.id, x: enemy.x, y: enemy.y });

    if (runState.canAdvanceRound() && !this.roundOverlayVisible) {
      this.roundOverlayVisible = true;
      runState.addTalentPoint();
      this.player.setVelocity(0, 0);
      this.physics.pause();
      EventBus.emit("round-complete");
    }
  }

  private damagePlayer(amount: number, sourceId: string, from: { readonly x: number; readonly y: number }): void {
    if (this.gameOverTriggered) return;
    const now = this.time.now;
    if (this.player.isInvulnerable(now)) return;

    const runState = RunState.get();
    const before = runState.getHealth();
    runState.takeDamage(amount, sourceId);
    this.player.grantInvulnerability(now, PLAYER_INVINCIBILITY_MS);

    const push = knockbackVelocity(from, this.player, 180);
    this.player.setVelocity(push.x, push.y);
    this.feedback.flash(this.player, 0xff4466, 120);
    this.feedback.hitStop(COMBAT_TUNING.playerHurtHitStopMs);
    this.feedback.shake(COMBAT_TUNING.shakeOnHurt.durationMs, COMBAT_TUNING.shakeOnHurt.intensity);
    this.damageNumbers.show(this.player.x, this.player.y - 16, before - runState.getHealth(), "player");
    getAudioManager(this)?.playSfx("playerHurt");

    if (runState.isDead()) {
      runState.incrementCounter("deaths", 1);
      this.gameOverTriggered = true;
      this.player.setVelocity(0, 0);
      this.player.setTint(0x555566);
      this.tweens.add({ targets: this.player, alpha: 0.2, angle: 90, duration: COMBAT_TUNING.playerDeathDelayMs });
      this.time.delayedCall(COMBAT_TUNING.playerDeathDelayMs, () => void this.handleGameOver());
    }
  }

  private onPlayerProjectileHit(
    projectileBody: Parameters<Phaser.Types.Physics.Arcade.ArcadePhysicsCallback>[0],
    enemyBody: Parameters<Phaser.Types.Physics.Arcade.ArcadePhysicsCallback>[1]
  ): void {
    const projectile = toGameObject(projectileBody);
    const enemy = toGameObject(enemyBody);
    if (!(projectile instanceof Projectile) || !projectile.active) return;
    if (!(enemy instanceof Enemy) || !enemy.active) return;
    projectile.despawn();
    this.damageEnemy(enemy, projectile.damage, "ranged", 90, projectile);
  }

  private onEnemyContact(enemyBody: Parameters<Phaser.Types.Physics.Arcade.ArcadePhysicsCallback>[0]): void {
    const enemy = toGameObject(enemyBody);
    if (!(enemy instanceof Enemy) || !enemy.active) return;
    this.damagePlayer(enemy.getDamage(), enemy.profile.id, enemy);
  }

  private onEnemyProjectileHit(projectileBody: Parameters<Phaser.Types.Physics.Arcade.ArcadePhysicsCallback>[0]): void {
    const projectile = toGameObject(projectileBody);
    if (!(projectile instanceof Projectile) || !projectile.active) return;
    if (this.player.isInvulnerable(this.time.now)) return;
    projectile.despawn();
    this.damagePlayer(projectile.damage, "projectile", projectile);
  }

  // ---- CombatScene (used by Monster AI) --------------------------------------

  fireEnemyProjectile(from: Enemy, angle: number, config: EnemyProjectileConfig): void {
    getAudioManager(this)?.playSfx("enemyShoot");
    this.enemyProjectiles.fire({
      x: from.x,
      y: from.y,
      angle,
      speed: config.speed,
      damage: config.damage,
      textureKey: config.textureKey,
      lifetimeMs: COMBAT_TUNING.enemyProjectileLifetimeMs,
      now: this.time.now,
      rotate: false,
    });
  }

  summonEnemies(summoner: Enemy, enemyId: string, count: number): void {
    const profile = ALL_ENEMY_PROFILES[enemyId];
    if (profile === undefined) return;
    const spawnRng = RunState.get().rng.stream("spawns");
    for (let index = 0; index < count; index += 1) {
      const angle = spawnRng.float(0, Math.PI * 2);
      const minion = this.add.enemy(
        summoner.x + Math.cos(angle) * 24,
        summoner.y + Math.sin(angle) * 24,
        profile,
        getEnemyHpForRound(RunState.get().getRound(), profile)
      );
      minion.summonerId = summoner.enemyId;
      minion.hunt(this.time.now);
      this.enemies.add(minion);
    }
  }

  countSummons(summoner: Enemy): number {
    let alive = 0;
    for (const child of this.enemies.getChildren()) {
      if (child instanceof Enemy && child.active && child.summonerId === summoner.enemyId) alive += 1;
    }
    return alive;
  }

  // ---- Spawning & rounds -----------------------------------------------------

  private spawnEnemy(): void {
    const spawnRng = RunState.get().rng.stream("spawns");
    let x: number;
    let y: number;

    const spawnLayer = this.map.getObjectLayer("SpawnPoints");
    if (spawnLayer && spawnLayer.objects.length > 0) {
      const point = spawnRng.pick(spawnLayer.objects);
      x = point.x ?? 0;
      y = point.y ?? 0;
    } else {
      const bounds = this.physics.world.bounds;
      const side = spawnRng.int(0, 3);
      if (side === 0) {
        x = bounds.left;
        y = spawnRng.int(bounds.top, bounds.bottom);
      } else if (side === 1) {
        x = bounds.right;
        y = spawnRng.int(bounds.top, bounds.bottom);
      } else if (side === 2) {
        x = spawnRng.int(bounds.left, bounds.right);
        y = bounds.top;
      } else {
        x = spawnRng.int(bounds.left, bounds.right);
        y = bounds.bottom;
      }
    }

    const round = RunState.get().getRound();
    const profile = pickWeightedMonster(spawnRng.next());
    const enemy = this.add.enemy(x, y, profile, getEnemyHpForRound(round, profile));
    // Arena spawns come in hunting; room-based idle enemies arrive in Phase 3.
    enemy.hunt(this.time.now);
    this.enemies.add(enemy);
  }

  private startEnemySpawn(): void {
    this.time.addEvent({
      delay: ENEMY_SPAWN_INTERVAL_MS,
      callback: () => {
        if (this.roundOverlayVisible || this.paused || this.gameOverTriggered) return;
        const count = getSpawnCountForRound(RunState.get().getRound());
        for (let spawned = 0; spawned < count; spawned += 1) {
          this.spawnEnemy();
        }
      },
      loop: true,
    });
  }

  private async handleGameOver(): Promise<void> {
    if (this.scene.isActive("GameOverScene")) return;
    this.gameOverTriggered = true;
    getAudioManager(this)?.stopMusic();

    const runState = RunState.get();
    let rank: number | null = null;

    if (runState.getSessionId() !== null) {
      try {
        const payload = runState.toApiPayload();
        const result = await ApiService.submitScore({
          sessionId: payload.sessionId,
          score: payload.score,
          stats: payload.stats,
        });
        rank = result?.rank ?? null;
      } catch (error) {
        // Never block the transition on a failed submission.
        console.warn("Score submission failed", error);
      }
    }

    EventBus.emit("game-over", runState.getScore(), rank);
    this.scene.start("GameOverScene", { score: runState.getScore(), rank });
  }

  private onPauseResume = (): void => {
    this.paused = false;
    this.physics.resume();
  };

  private onPauseQuit = (): void => {
    this.gameOverTriggered = true;
    void this.handleGameOver();
  };

  private onRoundContinue = (): void => {
    const runState = RunState.get();
    const sessionId = runState.getSessionId();
    if (sessionId !== null) {
      // Fire-and-forget: round telemetry must never stall the game.
      ApiService.submitRound({
        sessionId,
        roundNumber: runState.getRound(),
        kills: runState.getRoundKills(),
        durationMs: runState.getRoundDurationMs(),
        scoreAtEnd: runState.getScore(),
      }).catch((error: unknown) => console.warn("Round submission failed", error));
    }
    runState.advanceRound();

    // Clear the field for the new round
    this.enemies.clear(true, true);
    this.playerProjectiles.despawnAll();
    this.enemyProjectiles.despawnAll();
    this.player.resetCombat();
    this.player.setPosition(this.map.widthInPixels / 2, this.map.heightInPixels / 2);

    this.roundOverlayVisible = false;
    this.physics.resume();
  };

  update(time: number) {
    if (this.roundOverlayVisible || this.gameOverTriggered) return;

    if (Phaser.Input.Keyboard.JustDown(this.keys.pause)) {
      this.paused = true;
      this.physics.pause();
      EventBus.emit("pause-requested");
      return;
    }
    if (this.paused) return;

    const actions = this.player.step(time, this.readInput(), RunState.get().getStats());
    for (const action of actions) this.resolveAction(action);

    const bounds = this.physics.world.bounds;
    this.playerProjectiles.cull(bounds);
    this.enemyProjectiles.cull(bounds);
  }
}
