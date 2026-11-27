import * as Phaser from "phaser";
import type {} from "../phaserExtensions";
import { EventBus } from "../EventBus";
import { RunState } from "../state/RunState";
import { ApiService } from "../services/ApiService";
import type { DungeonSceneData } from "./startRun";
import type { GameOverData } from "./GameOverScene";
import { COMBAT_TUNING, PLAYER_INVINCIBILITY_MS, PROJECTILE_SPEED } from "../config/gameplay";
import {
  BOSS_STAND_IN_SCALE,
  ELITE_SCALE,
  FLOOR_CLEAR_POINTS,
  getEnemyHp,
  ROOM_CLEAR_POINTS,
  type EncounterRank,
} from "../config/scaling";
import { DUNGEON_CAMERA } from "../config/ui";
import { getHeroProfile, PLAYER_CHARACTER_ID, DEFAULT_HERO_PROFILE } from "../content/heroes";
import { ALL_ENEMY_PROFILES } from "../content/enemies";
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
import { buildFloor, type BuiltFloor } from "../dungeon/FloorBuilder";
import { THEME_TILES } from "../dungeon/tiles";
import { floorRng } from "../shared/dungeon/generateFloor";
import { getRoomTemplate } from "../shared/dungeon/templates";
import type { RoomPlan } from "../shared/dungeon/types";
import { DUNGEON_TEXTURES, PORTAL_ANIMATION } from "../loaders/DungeonLoader";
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
  readonly interact: Phaser.Input.Keyboard.Key;
  readonly pause: Phaser.Input.Keyboard.Key;
}

/** The fight currently happening in a room (doors locked until all waves are dead). */
interface Encounter {
  readonly room: RoomPlan;
  waveIndex: number;
  spawningNextWave: boolean;
}

const SHOP_HEAL_PRICE = 20;
const SHOP_HEALS_PER_ROOM = 2;
const WAVE_GAP_MS = 700;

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

export class DungeonScene extends Phaser.Scene implements CombatScene {
  /** Exposed for Monster AI (CombatScene). */
  player!: Player;
  private floor!: BuiltFloor;
  private heroProfile: HeroProfile = DEFAULT_HERO_PROFILE;
  private playerProjectiles!: ProjectilePool;
  private enemyProjectiles!: ProjectilePool;
  private enemies!: Phaser.Physics.Arcade.Group;
  private keys!: InputKeys;
  private settings!: GameSettings;
  private feedback!: Feedback;
  private damageNumbers!: DamageNumbers;
  private encounter: Encounter | null = null;
  private interactables: Array<{ readonly sprite: Phaser.GameObjects.Sprite; readonly onInteract: () => void }> = [];
  private pointerAttackQueued = false;
  private pointerSecondaryQueued = false;
  private gameOverTriggered = false;
  private floorOverlayVisible = false;
  private paused = false;
  private sessionId: string | null = null;
  private continueRun = false;

  constructor() {
    super({ key: "DungeonScene" });
  }

  init(data: Partial<DungeonSceneData>) {
    this.sessionId = data.sessionId ?? null;
    this.continueRun = data.continueRun ?? false;
  }

  /** Phaser never calls a `shutdown()` method; cleanup is bound to the SHUTDOWN event in create(). */
  private cleanup(): void {
    this.scene.stop("UIScene");
    EventBus.removeListener("floor-continue", this.onFloorContinue);
    EventBus.removeListener("pause-resume", this.onPauseResume);
    EventBus.removeListener("pause-quit", this.onPauseQuit);
    this.feedback.destroy();
    this.damageNumbers.destroy();
  }

  create() {
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());

    // Reset scene state (persists across restarts when Phaser reuses the scene instance)
    this.gameOverTriggered = false;
    this.floorOverlayVisible = false;
    this.paused = false;
    this.encounter = null;
    this.interactables = [];
    this.pointerAttackQueued = false;
    this.pointerSecondaryQueued = false;

    this.settings = getSettings();
    this.setupInput();

    this.heroProfile = getHeroProfile(PLAYER_CHARACTER_ID) ?? DEFAULT_HERO_PROFILE;
    if (!this.continueRun) {
      RunState.start({ hero: this.heroProfile, sessionId: this.sessionId });
    }
    const runState = RunState.get();
    const plan = runState.getFloorPlan();

    this.floor = buildFloor(this, plan, floorRng(runState.seed, plan.floor, "decor"));
    const { bounds } = this.floor;
    this.physics.world.setBounds(bounds.x, bounds.y, bounds.width, bounds.height);

    const startRoom = plan.rooms.find((room) => room.id === plan.startRoomId);
    if (startRoom === undefined) throw new Error("Floor plan has no start room");
    const spawn = this.floor.roomCenter(startRoom);
    this.player = new Player(this, spawn.x, spawn.y, "player");

    const camera = this.cameras.main;
    camera.setBackgroundColor(THEME_TILES[plan.theme].background);
    camera.setViewport(0, DUNGEON_CAMERA.topInset, this.scale.width, this.scale.height - DUNGEON_CAMERA.topInset);
    camera.setZoom(DUNGEON_CAMERA.zoom);
    camera.startFollow(this.player, true, 0.12, 0.12);
    this.frameRoom(startRoom);

    this.feedback = new Feedback(this);
    this.damageNumbers = new DamageNumbers(this);
    this.playerProjectiles = new ProjectilePool(this, "player", COMBAT_TUNING.playerProjectilePoolSize);
    this.enemyProjectiles = new ProjectilePool(this, "enemy", COMBAT_TUNING.enemyProjectilePoolSize);
    this.enemies = this.physics.add.group({ runChildUpdate: false });

    const solids = [this.floor.wallLayer, this.floor.doorLayer];
    for (const layer of solids) {
      this.physics.add.collider(this.player, layer);
      this.physics.add.collider(this.enemies, layer);
      this.physics.add.collider(this.playerProjectiles.group, layer, (projectileBody) => this.despawnProjectile(projectileBody));
      this.physics.add.collider(this.enemyProjectiles.group, layer, (projectileBody) => this.despawnProjectile(projectileBody));
    }
    this.physics.add.overlap(this.playerProjectiles.group, this.enemies, (projectileBody, enemyBody) =>
      this.onPlayerProjectileHit(projectileBody, enemyBody)
    );
    // Sprite-vs-group overlaps always call back with (sprite, groupMember), whatever the argument order.
    this.physics.add.overlap(this.player, this.enemies, (...bodies) => this.onEnemyContact(bodies[1]));
    this.physics.add.overlap(this.player, this.enemyProjectiles.group, (...bodies) =>
      this.onEnemyProjectileHit(bodies[1])
    );

    this.scene.launch("UIScene");
    EventBus.on("floor-continue", this.onFloorContinue);
    EventBus.on("pause-resume", this.onPauseResume);
    EventBus.on("pause-quit", this.onPauseQuit);

    getAudioManager(this)?.stopMusic();
    getAudioManager(this)?.playMusic("combat");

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
      interact: keyboard.addKey(bindings.interact),
      pause: keyboard.addKey(bindings.pause),
    };

    // Right click throws in aim mode; don't open the browser menu over the canvas.
    this.input.mouse?.disableContextMenu();
    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      if (this.floorOverlayVisible) return;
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

  // ---- Rooms ---------------------------------------------------------------

  /** Keep the camera inside the current room; small rooms are centred. */
  private frameRoom(room: RoomPlan): void {
    const rect = this.floor.roomRect(room);
    this.cameras.main.setBounds(rect.x, rect.y, rect.width, rect.height);
  }

  private updateRooms(): void {
    const runState = RunState.get();
    const room = this.floor.roomAt(this.player.x, this.player.y);
    if (room === undefined) return;

    if (room.id !== runState.getCurrentRoomId()) {
      runState.enterRoom(room.id);
      runState.hooks.emit("onRoomEnter", { roomId: room.id, roomType: room.type });
      this.frameRoom(room);
      if (!runState.isRoomCleared(room.id) && room.waves.length === 0) {
        this.openPeacefulRoom(room);
      }
    }

    if (
      this.encounter === null &&
      !runState.isRoomCleared(room.id) &&
      room.waves.length > 0 &&
      this.floor.isDeepInside(room, this.player.x, this.player.y)
    ) {
      this.startEncounter(room);
    }

    if (this.encounter !== null && !this.encounter.spawningNextWave && this.aliveEnemies() === 0) {
      this.advanceEncounter();
    }
  }

  private startEncounter(room: RoomPlan): void {
    this.encounter = { room, waveIndex: -1, spawningNextWave: false };
    this.floor.lockDoors(room);
    getAudioManager(this)?.playSfx("telegraph");
    this.advanceEncounter();
  }

  private advanceEncounter(): void {
    const encounter = this.encounter;
    if (encounter === null) return;
    const nextIndex = encounter.waveIndex + 1;
    const wave = encounter.room.waves[nextIndex];
    if (wave === undefined) {
      this.encounter = null;
      this.clearRoom(encounter.room);
      return;
    }
    encounter.spawningNextWave = true;
    const delay = nextIndex === 0 ? 250 : WAVE_GAP_MS;
    this.time.delayedCall(delay, () => {
      if (this.encounter !== encounter) return;
      encounter.waveIndex = nextIndex;
      this.spawnWave(encounter.room, wave, nextIndex);
      encounter.spawningNextWave = false;
    });
  }

  private spawnWave(room: RoomPlan, wave: readonly string[], waveIndex: number): void {
    const markers = getRoomTemplate(room.templateId).spawns;
    const isBossWave = room.type === "boss" && waveIndex === 0;
    wave.forEach((enemyId, index) => {
      const marker = markers[index % markers.length];
      if (marker === undefined) return;
      const point = this.floor.spawnPoint(room, marker);
      const rank: EncounterRank = isBossWave ? "boss" : room.type === "elite" ? "elite" : "normal";
      this.spawnEnemy(enemyId, point.x, point.y, rank);
    });
  }

  private spawnEnemy(enemyId: string, x: number, y: number, rank: EncounterRank): Monster | null {
    const profile = ALL_ENEMY_PROFILES[enemyId];
    if (profile === undefined) return null;
    const enemy = this.add.enemy(x, y, profile, getEnemyHp(RunState.get().getFloor(), profile, rank));
    if (rank !== "normal") {
      enemy.setScale(enemy.scaleX * (rank === "boss" ? BOSS_STAND_IN_SCALE : ELITE_SCALE));
      enemy.rank = rank;
    }
    enemy.setAlpha(0);
    this.tweens.add({ targets: enemy, alpha: 1, duration: 300 });
    enemy.hunt(this.time.now);
    this.enemies.add(enemy);
    return enemy;
  }

  private aliveEnemies(): number {
    return this.enemies.getChildren().filter((child) => child instanceof Enemy && child.active).length;
  }

  private clearRoom(room: RoomPlan): void {
    const runState = RunState.get();
    this.floor.unlockDoors(room);
    if (!runState.clearRoom(room.id)) return;
    runState.addScore(ROOM_CLEAR_POINTS);
    runState.hooks.emit("onRoomClear", { roomId: room.id, roomType: room.type });
    getAudioManager(this)?.playSfx("roundComplete");

    const lootRng = runState.rng.stream("loot");
    if (room.type === "elite") {
      runState.addTalentPoint();
      runState.addGold(lootRng.int(8, 15));
    } else if (room.type === "combat") {
      runState.addGold(lootRng.int(2, 6));
    } else if (room.type === "boss") {
      this.onBossCleared(room);
    }
  }

  /** Treasure and shop rooms have no fight: they clear on entry and offer an interaction. */
  private openPeacefulRoom(room: RoomPlan): void {
    const runState = RunState.get();
    runState.clearRoom(room.id);
    const center = this.floor.roomCenter(room);

    if (room.type === "treasure") {
      const chest = this.add.sprite(center.x, center.y, DUNGEON_TEXTURES.chest, 0).setScale(2).setDepth(5);
      let opened = false;
      this.addInteractable(chest, () => {
        if (opened) return;
        opened = true;
        chest.setFrame(1);
        const lootRng = runState.rng.stream("loot");
        const gold = lootRng.int(10, 20);
        runState.addGold(gold);
        runState.heal(1);
        runState.hooks.emit("onPickup", { kind: "gold", amount: gold });
        this.damageNumbers.show(chest.x, chest.y - 12, gold, "crit");
        getAudioManager(this)?.playSfx("roundComplete");
      });
    } else if (room.type === "shop") {
      let healsLeft = SHOP_HEALS_PER_ROOM;
      const heart = this.add.sprite(center.x, center.y, DUNGEON_TEXTURES.heart).setScale(2).setDepth(5);
      const label = this.add
        .text(center.x, center.y + 22, `Heal ${SHOP_HEAL_PRICE}g`, { fontFamily: "monospace", fontSize: "10px", color: "#ffd23f" })
        .setOrigin(0.5, 0)
        .setDepth(5);
      this.addInteractable(heart, () => {
        if (healsLeft <= 0 || runState.getHealth() >= runState.getMaxHealth()) return;
        if (!runState.spendGold(SHOP_HEAL_PRICE)) return;
        healsLeft -= 1;
        runState.heal(1);
        getAudioManager(this)?.playSfx("menuAccept");
        if (healsLeft === 0) {
          heart.setAlpha(0.3);
          label.setText("Sold out");
        }
      });
    }
  }

  private addInteractable(sprite: Phaser.GameObjects.Sprite, onInteract: () => void): void {
    this.interactables.push({ sprite, onInteract });
  }

  /** Interact with whatever is in reach: on key press, or by walking over chests. */
  private updateInteractables(): void {
    const pressed = Phaser.Input.Keyboard.JustDown(this.keys.interact);
    for (const interactable of this.interactables) {
      const distance = Phaser.Math.Distance.Between(this.player.x, this.player.y, interactable.sprite.x, interactable.sprite.y);
      if (distance > 36) continue;
      const isChest = interactable.sprite.texture.key === DUNGEON_TEXTURES.chest;
      if (pressed || isChest) interactable.onInteract();
    }
  }

  private onBossCleared(room: RoomPlan): void {
    const runState = RunState.get();
    runState.addScore(FLOOR_CLEAR_POINTS);
    if (runState.isFinalFloor()) {
      runState.markVictory();
      this.gameOverTriggered = true;
      this.time.delayedCall(800, () => void this.handleGameOver(true));
      return;
    }
    const center = this.floor.roomCenter(room);
    const portal = this.add.sprite(center.x, center.y, DUNGEON_TEXTURES.portal).setScale(2).setDepth(4);
    portal.play(PORTAL_ANIMATION);
    let used = false;
    this.addInteractable(portal, () => {
      if (used) return;
      used = true;
      this.floorOverlayVisible = true;
      runState.addTalentPoint();
      this.player.setVelocity(0, 0);
      this.physics.pause();
      EventBus.emit("floor-complete");
    });
    this.add
      .text(center.x, center.y + 30, "Descend [interact]", { fontFamily: "monospace", fontSize: "10px", color: "#e8e8ff" })
      .setOrigin(0.5, 0)
      .setDepth(5);
  }

  private onFloorContinue = (): void => {
    RunState.get().advanceFloor();
    const data: DungeonSceneData = { sessionId: this.sessionId, continueRun: true };
    this.scene.restart(data);
  };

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
    const roll = rollDamage(baseDamage, runState.getStats(), runState.rng.stream("combat"));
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
    runState.addScore(enemy.getPoints() * (enemy.rank === "boss" ? 10 : enemy.rank === "elite" ? 2 : 1));
    runState.incrementCounter("kills", 1);
    runState.incrementFloorKill();
    runState.hooks.emit("onKill", { targetId: enemy.enemyId, enemyId: enemy.profile.id, x: enemy.x, y: enemy.y });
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
      this.time.delayedCall(COMBAT_TUNING.playerDeathDelayMs, () => void this.handleGameOver(false));
    }
  }

  private despawnProjectile(projectileBody: Parameters<Phaser.Types.Physics.Arcade.ArcadePhysicsCallback>[0]): void {
    const projectile = toGameObject(projectileBody);
    if (projectile instanceof Projectile) projectile.despawn();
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
    if (!(enemy instanceof Enemy) || !enemy.active || enemy.alpha < 0.9) return;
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
    const spawnRng = RunState.get().rng.stream("spawns");
    for (let index = 0; index < count; index += 1) {
      const angle = spawnRng.float(0, Math.PI * 2);
      const minion = this.spawnEnemy(
        enemyId,
        summoner.x + Math.cos(angle) * 24,
        summoner.y + Math.sin(angle) * 24,
        "normal"
      );
      if (minion !== null) minion.summonerId = summoner.enemyId;
    }
  }

  countSummons(summoner: Enemy): number {
    let alive = 0;
    for (const child of this.enemies.getChildren()) {
      if (child instanceof Enemy && child.active && child.summonerId === summoner.enemyId) alive += 1;
    }
    return alive;
  }

  // ---- Debug (test hook only) ----------------------------------------------------

  /** Move the player to the centre of a room. Returns false if the room does not exist. */
  debugTeleport(roomId: string): boolean {
    const room = RunState.get().getFloorPlan().rooms.find((candidate) => candidate.id === roomId);
    if (room === undefined) return false;
    const center = this.floor.roomCenter(room);
    this.player.setPosition(center.x, center.y);
    return true;
  }

  /** Kill every active enemy through the normal kill path (score, loot, hooks). */
  debugKillAll(): number {
    const targets = this.enemies.getChildren().filter((child): child is Enemy => child instanceof Enemy && child.active);
    for (const enemy of targets) {
      enemy.takeDamage(enemy.currentHp);
      this.killEnemy(enemy);
    }
    return targets.length;
  }

  /** Trigger every interactable in the current room (chest, shop, portal). */
  debugInteract(): void {
    for (const interactable of [...this.interactables]) interactable.onInteract();
  }

  // ---- Run end ---------------------------------------------------------------

  private async handleGameOver(victory: boolean): Promise<void> {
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
    const data: GameOverData = { score: runState.getScore(), rank, victory };
    this.scene.start("GameOverScene", data);
  }

  private onPauseResume = (): void => {
    this.paused = false;
    this.physics.resume();
  };

  private onPauseQuit = (): void => {
    this.gameOverTriggered = true;
    void this.handleGameOver(false);
  };

  update(time: number) {
    if (this.floorOverlayVisible || this.gameOverTriggered) return;

    if (Phaser.Input.Keyboard.JustDown(this.keys.pause)) {
      this.paused = true;
      this.physics.pause();
      EventBus.emit("pause-requested");
      return;
    }
    if (this.paused) return;

    const actions = this.player.step(time, this.readInput(), RunState.get().getStats());
    for (const action of actions) this.resolveAction(action);

    this.updateRooms();
    this.updateInteractables();

    const bounds = this.physics.world.bounds;
    this.playerProjectiles.cull(bounds);
    this.enemyProjectiles.cull(bounds);
  }
}

