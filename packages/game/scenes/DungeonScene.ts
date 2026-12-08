import * as Phaser from "phaser";
import type {} from "../phaserExtensions";
import { EventBus } from "../EventBus";
import { RunState } from "../state/RunState";
import type { DungeonSceneData } from "./startRun";
import type { GameOverData } from "./GameOverScene";
import { COMBAT_TUNING, PLAYER_INVINCIBILITY_MS, PROJECTILE_SPEED } from "../config/gameplay";
import {
  effectDamageScale,
  ELITE_SCALE,
  getBossHp,
  getEnemyDamage,
  getEnemyHp,
  tierDamage,
  type EncounterRank,
} from "../config/scaling";
import { DUNGEON_CAMERA, LOOT_STYLE, WORLD_TEXT_STYLE } from "../config/ui";
import { DEFAULT_HERO_PROFILE, heroAnimationPrefix, resolveV1Hero } from "../content/heroes";
import { getBoss, isBossId, THEME_BOSSES } from "../content/bosses";
import { createBossAnimations, preloadBoss } from "../loaders/BossLoader";
import { Boss } from "../entities/Boss";
import { ELITE_AFFIXES, type EliteAffix } from "../entities/Enemy";
import { BALANCE } from "../content/balance";
import { ALL_ENEMY_PROFILES } from "../content/enemies";
import { MAX_FLOOR } from "../shared/dungeon/generateFloor";
import type { EnemyProjectileConfig, HeroProfile } from "../content/types";
import { Enemy } from "../entities/Enemy";
import { Monster } from "../entities/Monster";
import { Player, type PlayerAction, type PlayerInput } from "../entities/Player";
import { Projectile, ProjectilePool } from "../entities/Projectile";
import type { CombatScene } from "../combat/CombatScene";
import { rollDamage } from "../combat/Damage";
import { isInArc, knockbackVelocity } from "../combat/Hitbox";
import { Feedback } from "../combat/Feedback";
import { COMBO_STEPS, type ComboStep } from "../combat/MeleeCombo";
import { DamageNumbers } from "../ui/DamageNumbers";
import { buildFloor, type BuiltFloor } from "../dungeon/FloorBuilder";
import { THEME_TILES, WORLD_TILE_SIZE } from "../dungeon/tiles";
import { chaseTarget, NavGrid, type ChaseRole, type GridPoint } from "../combat/Pathing";
import { floorRng, themeForFloor } from "../shared/dungeon/generateFloor";
import { getRoomTemplate, type SpawnMarker } from "../shared/dungeon/templates";
import { chestCarrierWave, hasChest, type RoomPlan } from "../shared/dungeon/types";
import { DUNGEON_TEXTURES, PORTAL_ANIMATION } from "../loaders/DungeonLoader";
import { getSettings, keyCodeToLabel, type GameSettings } from "@kensai/settings/settings";
import { MetaState } from "../state/MetaState";
import { PickupPool, XP_BASE_MAGNET, type Pickup, type PickupKind } from "../entities/Pickup";
import { WorldItem } from "../entities/WorldItem";
import type { FallenItem } from "../state/RoomLoot";
import { TalentRuntime } from "../builds/TalentRuntime";
import { ItemRuntime } from "../builds/ItemRuntime";
import { EMPTY_LOADOUT, type ItemRoll, type Loadout } from "../shared/loot/items";
import { getItemBase } from "../shared/loot/catalog";
import type { GameplayEffects } from "../builds/effects";
import type { Rarity } from "../shared/loot/rarity";
import { ABILITIES, ABILITY_TUNING, type AbilityId } from "../content/abilities";
import type { StatusKind } from "../combat/StatusEffects";
import { getAudioManager } from "../services/AudioManager";
import { getPlatform } from "../platform";
import type { CheckpointRequest } from "../shared/validation/checkpoints";
import { Analytics } from "../services/Analytics";
import { GamepadReader } from "../input/gamepad";
import { EMPTY_ACTION_FRAME, mergeActionFrames, type ActionFrame } from "../input/actions";
import { isTouchDevice, pickAutoAim, touchInput } from "../input/touch";
import type { TutorialStep } from "../content/tutorial";
import { FLOOR_MUSIC } from "../config/audio";
import { onSceneTeardown, type SceneTeardownReason } from "./sceneTeardown";

type HitSource = "melee" | "ranged" | "effect";

interface InputKeys {
  readonly up: Phaser.Input.Keyboard.Key;
  readonly down: Phaser.Input.Keyboard.Key;
  readonly left: Phaser.Input.Keyboard.Key;
  readonly right: Phaser.Input.Keyboard.Key;
  readonly attack: Phaser.Input.Keyboard.Key;
  readonly secondary: Phaser.Input.Keyboard.Key;
  readonly dodge: Phaser.Input.Keyboard.Key;
  readonly interact: Phaser.Input.Keyboard.Key;
  readonly talents: Phaser.Input.Keyboard.Key;
  readonly pause: Phaser.Input.Keyboard.Key;
}

/** A planned enemy of the room and the loot carrier it stands for. */
interface PlannedEnemy {
  readonly enemyId: string;
  readonly carrier: { readonly roomId: string; readonly wave: number; readonly slot: number };
}

/**
 * The fight currently happening in a room: planned enemies spawn on entry (up
 * to the alive cap, the rest step in as others die); doors open once all are dead.
 */
interface Encounter {
  readonly room: RoomPlan;
  spawning: boolean;
  readonly reserve: PlannedEnemy[];
  nextMarker: number;
  nextReinforcementAt: number;
}

const SHOP_HEAL_PRICE = BALANCE.shop.healPrice;
const HEART_DROP_CHANCE = 0.05;
const STATUS_KINDS_BY_PRIORITY: readonly StatusKind[] = ["stun", "burn", "poison", "bleed", "slow"];
const STATUS_TINTS: Readonly<Record<StatusKind, number>> = {
  burn: 0xff7a3d,
  poison: 0x7dff6b,
  bleed: 0xff3d5a,
  slow: 0x8ad4ff,
  stun: 0xffe14d,
};

type Positioned = Phaser.GameObjects.GameObject & { readonly x: number; readonly y: number };

/** What a thing in reach says over it: an action for the interact key, or a plain note. */
interface InteractPrompt {
  readonly text: string;
  /** Prefixed with the interact key ("[F] Descend"). */
  readonly usesKey: boolean;
}

interface Interactable {
  readonly sprite: Positioned;
  readonly onInteract: () => void;
  readonly prompt?: () => InteractPrompt | null;
}

const SHOP_HEALS_PER_ROOM = BALANCE.shop.healsPerShop;
/** Tint of a chest that can't open yet (its room still has enemies). */
const LOCKED_CHEST_TINT = 0x5a5a6a;

interface RoomChest {
  readonly sprite: Phaser.GameObjects.Sprite;
  locked: boolean;
}
const ENCOUNTER_SPAWN_DELAY_MS = 250;
/** The last swing of the melee combo. */
const COMBO_FINISHER_INDEX = COMBO_STEPS.length - 1;
/** Gap between reserve enemies stepping in, so a burst of kills doesn't pop several at once. */
const REINFORCEMENT_GAP_MS = 300;
/** Enemies sharing a spawn marker step out on a small spiral, this far apart (px). */
const SPAWN_SPREAD_PX = 14;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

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
  /** Flow fields over the floor's tiles, for enemies walking around walls (combat/Pathing.ts). */
  private navGrid: NavGrid | null = null;
  private heroProfile: HeroProfile = DEFAULT_HERO_PROFILE;
  private playerProjectiles!: ProjectilePool;
  private enemyProjectiles!: ProjectilePool;
  private enemies!: Phaser.Physics.Arcade.Group;
  private keys!: InputKeys;
  private settings!: GameSettings;
  private feedback!: Feedback;
  private damageNumbers!: DamageNumbers;
  private encounter: Encounter | null = null;
  private interactables: Interactable[] = [];
  /** "[F] Descend" over whatever the interact key would use. */
  private interactPrompt: Phaser.GameObjects.Text | null = null;
  /** Treasure and shop room chests by room id: locked until the room's enemies are all dead. */
  private chests = new Map<string, RoomChest>();
  private pickups!: PickupPool;
  /** Gear lying on this floor, waiting to be picked up. */
  private worldItems: WorldItem[] = [];
  private hoveredItem: WorldItem | null = null;
  /** The player's last position on open floor, where a dash that ends inside a wall is put back. */
  private lastSafePosition: { x: number; y: number } = { x: 0, y: 0 };
  private talentRuntime: TalentRuntime | null = null;
  private itemRuntime: ItemRuntime | null = null;
  /** A modal (talents, revive) is open: the world is frozen. */
  private modalOpen = false;
  /** Shadow Clone: copies the player's throws while it lasts. */
  private shadowClone: Phaser.GameObjects.Sprite | null = null;
  /** Whirlwind: the spin's repeating hits. */
  private whirlwind: Phaser.Time.TimerEvent | null = null;
  private pointerAttackQueued = false;
  private pointerSecondaryQueued = false;
  /** A mouse button pressed on the world is still down. */
  private pointerAttackHeld = false;
  private pointerSecondaryHeld = false;
  private gameOverTriggered = false;
  private floorOverlayVisible = false;
  private paused = false;
  /** When the world froze for the pause menu or a modal (game loop time); null while it runs. */
  private frozenAt: number | null = null;
  private runId: string | null = null;
  private seed: string | undefined = undefined;
  private floorSeed: string | undefined = undefined;
  private advancingFloor = false;
  private heroId: string | undefined = undefined;
  private readonly gamepad = new GamepadReader();
  /** This frame's merged keyboard/mouse, gamepad and touch actions. */
  private actions: ActionFrame = EMPTY_ACTION_FRAME;
  private tutorialActive = false;
  private tutorialStart = { x: 0, y: 0 };
  private mode: "standard" | "daily" = "standard";
  private tier = 1;
  private loadout: Loadout = EMPTY_LOADOUT;
  private spec: string | undefined;
  private continueRun = false;

  constructor() {
    super({ key: "DungeonScene" });
  }

  init(data: Partial<DungeonSceneData>) {
    this.runId = data.runId ?? null;
    this.seed = data.seed;
    this.floorSeed = data.floorSeed;
    this.advancingFloor = false;
    this.continueRun = data.continueRun ?? false;
    this.heroId = data.heroId;
    this.mode = data.mode ?? this.mode;
    if (!this.continueRun) {
      this.tier = data.tier ?? 1;
      this.loadout = data.loadout ?? EMPTY_LOADOUT;
      this.spec = data.spec;
    }
  }

  /** Phaser never calls a `shutdown()` method; cleanup is bound to the SHUTDOWN event in create(). */
  private cleanup(reason: SceneTeardownReason): void {
    // When the whole game is destroyed the scene manager is already gone; UIScene cleans itself up then.
    if (reason === "shutdown") this.scene.stop("UIScene");
    EventBus.removeListener("floor-continue", this.onFloorContinue);
    EventBus.removeListener("talents-changed", this.onTalentsChanged);
    EventBus.removeListener("talents-closed", this.onModalClosed);
    EventBus.removeListener("tutorial-finished", this.onTutorialFinished);
    EventBus.removeListener("revive-chosen", this.onReviveChosen);
    EventBus.removeListener("loot-dropped", this.onLootDropped);
    this.setHoveredItem(null);
    this.worldItems = [];
    getPlatform().gameplayStop();
    this.talentRuntime?.dispose();
    this.talentRuntime = null;
    this.whirlwind?.remove();
    this.whirlwind = null;
    this.shadowClone = null;
    this.itemRuntime?.dispose();
    this.itemRuntime = null;
    EventBus.removeListener("loadout-changed", this.onLoadoutChanged);
    EventBus.removeListener("pause-resume", this.onPauseResume);
    EventBus.removeListener("pause-quit", this.onPauseQuit);
    EventBus.removeListener("game-hidden", this.onGameHidden);
    this.feedback.destroy();
    this.damageNumbers.destroy();
  }

  /** Load only this floor's boss; later floors stream in when reached. */
  preload() {
    const floor = this.continueRun ? RunState.get().getFloor() : 1;
    const boss = getBoss(THEME_BOSSES[themeForFloor(floor)]);
    if (boss !== undefined) preloadBoss(this, boss);
  }

  create() {
    onSceneTeardown(this, (reason) => this.cleanup(reason));
    createBossAnimations(this);

    // Reset scene state (persists across restarts when Phaser reuses the scene instance)
    this.gameOverTriggered = false;
    this.floorOverlayVisible = false;
    this.paused = false;
    // Quitting from the pause menu leaves the clock and tweens frozen; a new run starts them again.
    this.frozenAt = null;
    this.time.paused = false;
    this.tweens.resumeAll();
    this.encounter = null;
    this.interactables = [];
    this.interactPrompt = null;
    this.chests = new Map();
    this.pickups = new PickupPool(this);
    this.worldItems = [];
    this.hoveredItem = null;
    this.modalOpen = false;
    this.shadowClone = null;
    this.whirlwind = null;
    this.pointerAttackQueued = false;
    this.pointerSecondaryQueued = false;
    this.pointerAttackHeld = false;
    this.pointerSecondaryHeld = false;

    this.settings = getSettings();
    this.setupInput();

    this.heroProfile = this.continueRun ? RunState.get().hero : resolveV1Hero(this.heroId);
    if (!this.continueRun) {
      const runId = this.runId;
      RunState.start({
        hero: this.heroProfile,
        runId,
        ...(this.seed !== undefined && { seed: this.seed }),
        ...(this.floorSeed !== undefined && { floorSeed: this.floorSeed }),
        ...(runId !== null && { sendCheckpoint: (checkpoint: CheckpointRequest) => getPlatform().sendCheckpoint(runId, checkpoint) }),
        tier: this.tier,
        loadout: this.loadout,
        mode: this.mode,
        spec: this.spec ?? MetaState.get().getSpec(this.heroProfile.id),
      });
    }
    const runState = RunState.get();
    const plan = runState.getFloorPlan();

    this.floor = buildFloor(this, plan, floorRng(runState.seed, plan.floor, "decor"));
    const { bounds } = this.floor;
    const { wallLayer, doorLayer } = this.floor;
    this.navGrid = new NavGrid(
      this.floor.map.width,
      this.floor.map.height,
      (tileX, tileY) => wallLayer.getTileAt(tileX, tileY)?.collides === true || doorLayer.getTileAt(tileX, tileY) !== null
    );
    this.physics.world.setBounds(bounds.x, bounds.y, bounds.width, bounds.height);

    const startRoom = plan.rooms.find((room) => room.id === plan.startRoomId);
    if (startRoom === undefined) throw new Error("Floor plan has no start room");
    const spawn = this.floor.roomCenter(startRoom);
    this.player = new Player(this, spawn.x, spawn.y, heroAnimationPrefix(MetaState.get().getSkin(this.heroProfile.id)), this.heroProfile.attackStyle);
    this.lastSafePosition = { x: spawn.x, y: spawn.y };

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
    EventBus.on("talents-changed", this.onTalentsChanged);
    EventBus.on("talents-closed", this.onModalClosed);
    EventBus.on("revive-chosen", this.onReviveChosen);
    EventBus.on("loot-dropped", this.onLootDropped);
    getPlatform().gameplayStart();
    if (this.continueRun) {
      Analytics.track("floor_reached", { floor: runState.getFloor(), hero: runState.hero.id });
    } else {
      Analytics.track("run_start", { hero: runState.hero.id, mode: this.mode, seed: runState.seed, tier: runState.tier, spec: runState.spec });
    }
    this.talentRuntime = new TalentRuntime(runState.hooks, this.createGameplayEffects());
    this.talentRuntime.sync(runState.getTalentTree(), runState.getTalentBuild());
    this.syncAbility();
    this.itemRuntime = new ItemRuntime(runState.hooks, this.createGameplayEffects());
    this.itemRuntime.equip(runState.loadout);
    EventBus.on("loadout-changed", this.onLoadoutChanged);
    EventBus.on("pause-resume", this.onPauseResume);
    EventBus.on("pause-quit", this.onPauseQuit);
    EventBus.on("game-hidden", this.onGameHidden);

    getAudioManager(this)?.stopMusic();
    getAudioManager(this)?.playMusic(FLOOR_MUSIC[plan.theme], this);
    // The boss track and the next floor's, ready before they are needed.
    getAudioManager(this)?.prefetchMusic(this, ["boss", FLOOR_MUSIC[themeForFloor(runState.getFloor() + 1)]]);

    this.tutorialActive = !this.continueRun && !MetaState.get().isTutorialDone();
    if (this.tutorialActive) {
      this.tutorialStart = { x: this.player.x, y: this.player.y };
      // A little gold to practise picking up.
      this.dropPickups(this.player.x + 70, this.player.y + 20, "gold", 3);
      EventBus.on("tutorial-finished", this.onTutorialFinished);
      this.time.delayedCall(100, () => EventBus.emit("tutorial-started", this.heroProfile.attackStyle));
    }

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
      talents: keyboard.addKey(bindings.talents),
      pause: keyboard.addKey(bindings.pause),
    };

    // Right click throws in aim mode; don't open the browser menu over the canvas.
    this.input.mouse?.disableContextMenu();
    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      // Touches drive the on-screen controls (UIScene), never mouse attacks.
      if (this.floorOverlayVisible || pointer.wasTouch) return;
      if (this.settings.aimMode === "aim") {
        if (pointer.rightButtonDown()) {
          this.pointerSecondaryQueued = true;
          this.pointerSecondaryHeld = true;
        } else if (pointer.leftButtonDown()) {
          this.pointerAttackQueued = true;
          this.pointerAttackHeld = true;
        }
      }
      // Focus canvas on click so keyboard input works reliably
      this.scale.canvas?.setAttribute("tabindex", "0");
      this.scale.canvas?.focus();
    });
  }

  /** Keyboard and mouse as an action frame. Mouse aim only for real mice, not touches. */
  private readKeyboardFrame(): ActionFrame {
    let moveX = 0;
    let moveY = 0;
    if (this.keys.left.isDown) moveX -= 1;
    if (this.keys.right.isDown) moveX += 1;
    if (this.keys.up.isDown) moveY -= 1;
    if (this.keys.down.isDown) moveY += 1;

    let aimAngle: number | null = null;
    const pointer = this.input.activePointer;
    if (this.settings.aimMode === "aim" && !pointer.wasTouch) {
      pointer.updateWorldPoint(this.cameras.main);
      if (Number.isFinite(pointer.worldX) && Number.isFinite(pointer.worldY)) {
        aimAngle = Phaser.Math.Angle.Between(this.player.x, this.player.y, pointer.worldX, pointer.worldY);
      }
    }

    // Holding a mouse button keeps attacking (the cooldowns pace the repeats). A press
    // ends on release or when an overlay opens, so a held click never carries over.
    const mouseCanAttack = this.settings.aimMode === "aim" && !pointer.wasTouch && !this.floorOverlayVisible && !this.modalOpen;
    this.pointerAttackHeld = this.pointerAttackHeld && mouseCanAttack && pointer.leftButtonDown();
    this.pointerSecondaryHeld = this.pointerSecondaryHeld && mouseCanAttack && pointer.rightButtonDown();

    const frame: ActionFrame = {
      moveX,
      moveY,
      aimAngle,
      attack: this.keys.attack.isDown || this.pointerAttackQueued || this.pointerAttackHeld,
      secondary: this.keys.secondary.isDown || this.pointerSecondaryQueued || this.pointerSecondaryHeld,
      dodgePressed: Phaser.Input.Keyboard.JustDown(this.keys.dodge),
      interactPressed: Phaser.Input.Keyboard.JustDown(this.keys.interact),
      talentsPressed: Phaser.Input.Keyboard.JustDown(this.keys.talents),
      pausePressed: Phaser.Input.Keyboard.JustDown(this.keys.pause),
    };
    this.pointerAttackQueued = false;
    this.pointerSecondaryQueued = false;
    return frame;
  }

  /** The player's input this frame; touch play gets aim assist toward nearby enemies. */
  private readInput(): PlayerInput {
    const actions = this.actions;
    let aimAngle = actions.aimAngle;
    if (aimAngle === null && touchInput.active) {
      const targets = this.enemies
        .getChildren()
        .filter((child): child is Enemy => child instanceof Enemy && child.active && !child.isDead());
      aimAngle = pickAutoAim(this.player, { x: actions.moveX, y: actions.moveY }, targets);
    }
    return {
      moveX: actions.moveX,
      moveY: actions.moveY,
      attack: actions.attack,
      secondary: actions.secondary,
      dodge: actions.dodgePressed,
      aimAngle,
    };
  }

  // ---- Rooms ---------------------------------------------------------------

  /**
   * Arcade physics has no continuous collision, so a fast dash (or a lag spike
   * mid-dodge) can carry the player through a wall or a locked door. Whenever
   * the player's feet end up off the open floor, put them back where they last stood.
   */
  private keepPlayerInside(): void {
    const body = this.player.body;
    if (!(body instanceof Phaser.Physics.Arcade.Body)) return;
    if (this.isOpenFloor(body.center.x, body.center.y)) {
      this.lastSafePosition = { x: this.player.x, y: this.player.y };
      return;
    }
    body.reset(this.lastSafePosition.x, this.lastSafePosition.y);
  }

  /** A point inside a room, off walls and locked doors, and inside the fight's room while its doors are locked. */
  private isOpenFloor(worldX: number, worldY: number): boolean {
    const room = this.floor.roomAt(worldX, worldY);
    if (room === undefined) return false;
    if (this.floor.wallLayer.getTileAtWorldXY(worldX, worldY)?.collides === true) return false;
    if (this.floor.doorLayer.getTileAtWorldXY(worldX, worldY) !== null) return false;
    const encounter = this.encounter;
    if (encounter !== null && !hasChest(encounter.room.type) && room.id !== encounter.room.id) return false;
    return true;
  }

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
      if (!runState.isRoomCleared(room.id)) {
        // Rooms without enemies (the start) clear on entry.
        if (room.waves.length === 0) runState.clearRoom(room.id);
        // A treasure room's chest waits, locked, for its enemies to die.
        if (room.type === "treasure") this.placeChest(room);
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

    const encounter = this.encounter;
    if (encounter === null || encounter.spawning) return;
    if (encounter.reserve.length > 0) {
      this.spawnReinforcements(encounter);
    } else if (this.aliveEnemies() === 0) {
      this.encounter = null;
      this.clearRoom(encounter.room);
    }
  }

  private startEncounter(room: RoomPlan): void {
    const encounter: Encounter = { room, spawning: true, reserve: [], nextMarker: 0, nextReinforcementAt: 0 };
    this.encounter = encounter;
    // Chest rooms keep their doors open: the chest is what waits for the room to be cleared.
    if (!hasChest(room.type)) {
      this.floor.lockDoors(room);
      getAudioManager(this)?.playSfx("doorLock");
    }
    this.time.delayedCall(ENCOUNTER_SPAWN_DELAY_MS, () => {
      if (this.encounter !== encounter) return;
      // A moment to see the room before anything can land a hit.
      this.player.grantInvulnerability(this.time.now, COMBAT_TUNING.roomEntryGraceMs);
      this.spawnRoomEnemies(encounter);
      encounter.spawning = false;
    });
  }

  /**
   * Spawn the room's planned enemies at once, up to `maxAliveEnemies`; the rest
   * wait in `reserve` and step in as others die. The plan's waves still name
   * each enemy (`wave`, `slot`) for loot carriers; they no longer come in turns.
   */
  private spawnRoomEnemies(encounter: Encounter): void {
    const { room } = encounter;
    const planned: PlannedEnemy[] = room.waves.flatMap((wave, waveIndex) =>
      wave.map((enemyId, slot) => ({ enemyId, carrier: { roomId: room.id, wave: waveIndex, slot } }))
    );
    const maxAlive = BALANCE.encounters.maxAliveEnemies;
    planned.forEach((enemy, index) => {
      if (index < maxAlive) this.spawnPlannedEnemy(encounter, enemy);
      else encounter.reserve.push(enemy);
    });
  }

  /** Bring in waiting enemies, one at a time, while fewer than the cap are alive. */
  private spawnReinforcements(encounter: Encounter): void {
    if (this.time.now < encounter.nextReinforcementAt) return;
    if (this.aliveEnemies() >= BALANCE.encounters.maxAliveEnemies) return;
    const next = encounter.reserve.shift();
    if (next === undefined) return;
    this.spawnPlannedEnemy(encounter, next);
    encounter.nextReinforcementAt = this.time.now + REINFORCEMENT_GAP_MS;
  }

  private spawnPlannedEnemy(encounter: Encounter, planned: PlannedEnemy): void {
    const { room } = encounter;
    if (room.type === "boss" && isBossId(planned.enemyId)) {
      const center = this.floor.roomCenter(room);
      const boss = this.spawnBoss(planned.enemyId, center.x, center.y - 60);
      if (boss !== null) boss.lootCarrier = planned.carrier;
      return;
    }
    const markers = getRoomTemplate(room.templateId).spawns;
    const marker = this.markerAwayFromPlayer(room, markers, encounter.nextMarker % markers.length);
    // Enemies sharing a marker in the opening batch step out on a spiral; later ones cycle back to ring 0.
    const ring = encounter.spawning ? Math.floor(encounter.nextMarker / markers.length) : 0;
    encounter.nextMarker += 1;
    if (marker === undefined) return;
    const point = this.floor.spawnPoint(room, marker);
    const angle = ring * GOLDEN_ANGLE;
    const radius = ring === 0 ? 0 : SPAWN_SPREAD_PX * Math.sqrt(ring);
    const rank: EncounterRank = room.type === "elite" ? "elite" : "normal";
    const enemy = this.spawnEnemy(planned.enemyId, point.x + Math.cos(angle) * radius, point.y + Math.sin(angle) * radius, rank);
    if (enemy !== null) enemy.lootCarrier = planned.carrier;
  }

  /** The marker at `index`, or the one farthest from the player when that one is too close to spawn on. */
  private markerAwayFromPlayer(room: RoomPlan, markers: readonly SpawnMarker[], index: number): SpawnMarker | undefined {
    const preferred = markers[index];
    if (preferred === undefined) return undefined;
    const distanceTo = (marker: SpawnMarker): number => {
      const point = this.floor.spawnPoint(room, marker);
      return Phaser.Math.Distance.Between(point.x, point.y, this.player.x, this.player.y);
    };
    if (distanceTo(preferred) >= COMBAT_TUNING.minSpawnDistance) return preferred;
    return markers.reduce((best, marker) => (distanceTo(marker) > distanceTo(best) ? marker : best), preferred);
  }

  private spawnEnemy(enemyId: string, x: number, y: number, rank: EncounterRank): Monster | null {
    const profile = ALL_ENEMY_PROFILES[enemyId];
    if (profile === undefined) return null;
    const enemy = this.add.enemy(x, y, profile, getEnemyHp(RunState.get().getFloor(), profile, rank, RunState.get().tier));
    if (rank === "elite") {
      enemy.setScale(enemy.scaleX * ELITE_SCALE);
      enemy.rank = "elite";
      this.applyAffix(enemy, RunState.get().rng.stream("spawns").pick(ELITE_AFFIXES));
    }
    enemy.setAlpha(0);
    this.tweens.add({ targets: enemy, alpha: 1, duration: 300 });
    enemy.hunt(this.time.now);
    this.enemies.add(enemy);
    return enemy;
  }

  private spawnBoss(bossId: string, x: number, y: number): Boss | null {
    const boss = getBoss(bossId);
    if (boss === undefined) return null;
    const instance = new Boss(this, x, y, boss, getBossHp(RunState.get().getFloor(), boss.baseHp, RunState.get().tier));
    instance.setAlpha(0);
    this.tweens.add({ targets: instance, alpha: 1, duration: 500 });
    this.enemies.add(instance);
    this.cameras.main.shake(300, 0.004);
    getAudioManager(this)?.playMusic("boss", this);
    EventBus.emit("boss-health", boss.id, instance.currentHp, instance.maxHp);
    return instance;
  }

  /** Elite modifiers: fast (speed), shielded (blocks the first hits), explosive (bursts on death). */
  private applyAffix(enemy: Enemy, affix: EliteAffix): void {
    enemy.affix = affix;
    switch (affix) {
      case "fast":
        enemy.speedMultiplier = 1.5;
        enemy.setTint(0xffe066);
        return;
      case "shielded":
        enemy.blockHits = 3;
        enemy.setTint(0x8ad4ff);
        return;
      case "explosive":
        enemy.setTint(0xff8a3d);
        return;
      default: {
        const exhaustiveCheck: never = affix;
        throw new Error(`Unhandled affix: ${String(exhaustiveCheck)}`);
      }
    }
  }

  private aliveEnemies(): number {
    return this.enemies.getChildren().filter((child) => child instanceof Enemy && child.active).length;
  }

  private clearRoom(room: RoomPlan): void {
    const runState = RunState.get();
    this.floor.unlockDoors(room);
    if (!runState.clearRoom(room.id)) return;
    runState.hooks.emit("onRoomClear", { roomId: room.id, roomType: room.type });
    Analytics.track("room_clear", { floor: runState.getFloor(), roomType: room.type, kills: runState.getFloorKills() });
    getAudioManager(this)?.playSfx("roomClear");

    const lootRng = runState.rng.stream("loot");
    const center = this.floor.roomCenter(room);
    if (room.type === "elite") {
      this.dropPickups(center.x, center.y, "gold", lootRng.int(8, 15));
    } else if (room.type === "combat") {
      this.dropPickups(center.x, center.y, "gold", lootRng.int(2, 6));
    } else if (room.type === "boss") {
      this.onBossCleared(room);
    }
    if (hasChest(room.type)) {
      this.unlockChest(this.placeChest(room));
      if (room.type === "shop") this.openShop(room);
    }
  }

  /** The room's chest (one per room): locked while its enemies live. */
  private placeChest(room: RoomPlan): RoomChest {
    const existing = this.chests.get(room.id);
    if (existing !== undefined) return existing;
    const center = this.floor.roomCenter(room);
    const sprite = this.add.sprite(center.x, center.y, DUNGEON_TEXTURES.chest, 0).setScale(2).setDepth(5);
    sprite.setTint(LOCKED_CHEST_TINT);
    const chest: RoomChest = { sprite, locked: true };
    this.chests.set(room.id, chest);
    let opened = false;
    this.addInteractable(
      sprite,
      () => {
        if (opened || chest.locked) return;
        opened = true;
        this.openChest(room, sprite);
      },
      () => (chest.locked && !opened ? { text: "Locked: defeat the room's enemies", usesKey: false } : null)
    );
    return chest;
  }

  private unlockChest(chest: RoomChest): void {
    if (!chest.locked) return;
    chest.locked = false;
    chest.sprite.clearTint();
    this.tweens.add({ targets: chest.sprite, scale: chest.sprite.scale * 1.2, duration: 140, yoyo: true });
  }

  /** Gold, XP gems, hearts, and the item the server put in it (if any) burst out. */
  private openChest(room: RoomPlan, sprite: Phaser.GameObjects.Sprite): void {
    const runState = RunState.get();
    const { gold, xpPerFloor, hearts } = BALANCE.rewards.chest;
    sprite.setFrame(1);
    getAudioManager(this)?.playSfx("chestOpen");
    const lootRng = runState.rng.stream("loot");
    this.dropPickups(sprite.x, sprite.y, "gold", lootRng.int(gold.min, gold.max));
    this.dropPickups(sprite.x, sprite.y, "xp", lootRng.int(xpPerFloor.min, xpPerFloor.max) * runState.getFloor());
    const heartCount = lootRng.int(hearts.min, hearts.max);
    for (let index = 0; index < heartCount; index += 1) this.dropPickups(sprite.x, sprite.y, "heart", 1);
    this.dropItems(runState.dropCarriedLoot({ roomId: room.id, wave: chestCarrierWave(room), slot: 0 }, sprite.x, sprite.y));
  }

  /** Shop: heals for gold (a few per room). */
  private openShop(room: RoomPlan): void {
    const runState = RunState.get();
    const center = this.floor.roomCenter(room);
    let healsLeft = SHOP_HEALS_PER_ROOM;
    const heart = this.add.sprite(center.x, center.y + 30, DUNGEON_TEXTURES.heart).setScale(2).setDepth(5);
    const priceStyle = WORLD_TEXT_STYLE.price;
    const priceLabel = this.add
      .text(heart.x, heart.y + 18, "", this.worldTextStyle(priceStyle.fontSize, priceStyle.affordable))
      .setOrigin(0.5, 0)
      .setDepth(WORLD_TEXT_STYLE.prompt.depth);
    // The price tag: gold while affordable, red when short, and how many heals are left.
    const refreshPrice = (): void => {
      if (!priceLabel.active) return;
      if (healsLeft <= 0) {
        priceLabel.setText("Sold out").setColor(priceStyle.soldOut);
        return;
      }
      const affordable = runState.getGold() >= SHOP_HEAL_PRICE;
      priceLabel
        .setText(`+1 HP  ·  ${SHOP_HEAL_PRICE} gold  (${healsLeft} left)`)
        .setColor(affordable ? priceStyle.affordable : priceStyle.tooExpensive);
    };
    refreshPrice();
    this.events.on(Phaser.Scenes.Events.UPDATE, refreshPrice);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.events.off(Phaser.Scenes.Events.UPDATE, refreshPrice));
    this.addInteractable(
      heart,
      () => {
        if (healsLeft <= 0 || runState.getHealth() >= runState.getMaxHealth()) return;
        if (!runState.spendGold(SHOP_HEAL_PRICE)) return;
        healsLeft -= 1;
        runState.heal(1);
        getAudioManager(this)?.playSfx("menuAccept");
        if (healsLeft === 0) heart.setAlpha(0.3);
      },
      () => {
        if (healsLeft <= 0) return null;
        if (runState.getHealth() >= runState.getMaxHealth()) return { text: "Full health", usesKey: false };
        if (runState.getGold() < SHOP_HEAL_PRICE) return { text: `Need ${SHOP_HEAL_PRICE} gold`, usesKey: false };
        return { text: `Buy heal (${SHOP_HEAL_PRICE} gold)`, usesKey: true };
      }
    );
  }

  private addInteractable(sprite: Positioned, onInteract: () => void, prompt?: () => InteractPrompt | null): void {
    this.interactables.push({ sprite, onInteract, ...(prompt !== undefined && { prompt }) });
  }

  /** Text style for world labels: outlined so it reads on any floor. */
  private worldTextStyle(fontSize: string, color: string): Phaser.Types.GameObjects.Text.TextStyle {
    return { fontFamily: WORLD_TEXT_STYLE.fontFamily, fontSize, color, stroke: WORLD_TEXT_STYLE.stroke, strokeThickness: WORLD_TEXT_STYLE.strokeThickness };
  }

  /** The interact key as shown in prompts: the bound key, or the touch USE button. */
  private interactKeyLabel(): string {
    return isTouchDevice() ? "USE" : keyCodeToLabel(this.settings.keybindings.interact);
  }

  /** Interact with whatever is in reach: on key press, or by walking over chests. Shows the nearest one's prompt. */
  private updateInteractables(): void {
    const pressed = this.actions.interactPressed;
    let nearest: { readonly interactable: Interactable; readonly prompt: InteractPrompt } | null = null;
    let nearestDistance = Number.POSITIVE_INFINITY;
    for (const interactable of this.interactables) {
      const distance = Phaser.Math.Distance.Between(this.player.x, this.player.y, interactable.sprite.x, interactable.sprite.y);
      if (distance > WORLD_TEXT_STYLE.interactRange) continue;
      const isChest =
        interactable.sprite instanceof Phaser.GameObjects.Sprite && interactable.sprite.texture.key === DUNGEON_TEXTURES.chest;
      if (pressed || isChest) interactable.onInteract();
      const prompt = interactable.prompt?.() ?? null;
      if (prompt !== null && distance < nearestDistance) {
        nearest = { interactable, prompt };
        nearestDistance = distance;
      }
    }
    this.showInteractPrompt(nearest);
  }

  private showInteractPrompt(target: { readonly interactable: Interactable; readonly prompt: InteractPrompt } | null): void {
    if (target === null) {
      this.interactPrompt?.setVisible(false);
      return;
    }
    const style = WORLD_TEXT_STYLE.prompt;
    if (this.interactPrompt === null || !this.interactPrompt.active) {
      this.interactPrompt = this.add.text(0, 0, "", this.worldTextStyle(style.fontSize, style.color)).setOrigin(0.5, 1).setDepth(style.depth);
    }
    const { sprite } = target.interactable;
    const text = target.prompt.usesKey ? `[${this.interactKeyLabel()}] ${target.prompt.text}` : target.prompt.text;
    this.interactPrompt
      .setText(text)
      .setColor(target.prompt.usesKey ? style.keyColor : style.color)
      .setPosition(sprite.x, sprite.y - style.offsetY)
      .setVisible(true);
  }

  private onBossCleared(room: RoomPlan): void {
    const runState = RunState.get();
    getAudioManager(this)?.playMusic(FLOOR_MUSIC[runState.getFloorPlan().theme], this);
    const center = this.floor.roomCenter(room);
    if (runState.isFinalFloor()) {
      getAudioManager(this)?.playSfx("victory");
      runState.markVictory();
      this.gameOverTriggered = true;
      this.time.delayedCall(800, () => void this.handleGameOver(true));
      return;
    }
    if (runState.isCampaignFinale()) {
      // Victory: tier unlocked and bonus earned, but the dungeon keeps going down.
      getAudioManager(this)?.playSfx("victory");
      runState.markVictory();
      this.announceBanner(center.x, center.y - 40, "VICTORY!  The dungeon goes deeper...", "#ffd23f");
    }
    const portal = this.add.sprite(center.x, center.y, DUNGEON_TEXTURES.portal).setScale(2).setDepth(4);
    portal.play(PORTAL_ANIMATION);
    let used = false;
    this.addInteractable(
      portal,
      () => {
        if (used) return;
        used = true;
        this.interactPrompt?.setVisible(false);
        this.floorOverlayVisible = true;
        this.player.setVelocity(0, 0);
        this.physics.pause();
        EventBus.emit("floor-complete");
      },
      () => (used ? null : { text: "Descend", usesKey: true })
    );
    // Seen from across the room; the prompt over the portal takes over up close.
    this.add
      .text(center.x, center.y + 30, `Portal: press [${this.interactKeyLabel()}] to descend`, this.worldTextStyle(WORLD_TEXT_STYLE.prompt.fontSize, WORLD_TEXT_STYLE.prompt.color))
      .setOrigin(0.5, 0)
      .setDepth(5);
  }

  private onFloorContinue = (): void => {
    if (this.advancingFloor) return;
    this.advancingFloor = true;
    void this.continueToNextFloor();
  };

  /** The boss-clear checkpoint carries the next floor's seed; wait for it (bounded) first. */
  private async continueToNextFloor(): Promise<void> {
    const runState = RunState.get();
    await runState.flushCheckpoints();
    if (!this.scene.isActive()) return;
    runState.advanceFloor();
    const data: DungeonSceneData = { runId: this.runId, continueRun: true };
    this.scene.restart(data);
  }

  // ---- Player actions ------------------------------------------------------

  private resolveAction(action: PlayerAction): void {
    switch (action.kind) {
      case "melee":
        RunState.get().recordAttack();
        this.performMelee(action.step, action.angle);
        return;
      case "ranged":
        RunState.get().recordAttack();
        this.performRanged(action.angle);
        return;
      case "dodge":
        getAudioManager(this)?.playSfx("dodge");
        RunState.get().recordDodge();
        RunState.get().hooks.emit("onDodge", { x: this.player.x, y: this.player.y });
        return;
      case "ability": {
        const ability = RunState.get().getAbility();
        if (ability !== null) this.performAbility(ability, action.angle);
        return;
      }
      default: {
        const exhaustiveCheck: never = action;
        throw new Error(`Unhandled player action: ${JSON.stringify(exhaustiveCheck)}`);
      }
    }
  }

  // ---- Abilities (talent capstones, content/abilities.ts) -----------------------

  /** 0 ready, 1 just used; null without an ability (UIScene's ability slot). */
  abilityCooldownFraction(): number | null {
    if (this.player === undefined || !this.player.active) return null;
    return this.player.cooldowns(this.time.now).ability;
  }

  /** Put the learned capstone (if any) on the secondary button. */
  private syncAbility(): void {
    const ability = RunState.get().getAbility();
    this.player.setAbilityCooldown(ability === null ? null : ABILITIES[ability].cooldownMs);
    EventBus.emit("ability-changed", ability);
  }

  private performAbility(ability: AbilityId, angle: number): void {
    Analytics.track("ability_used", { ability, floor: RunState.get().getFloor() });
    switch (ability) {
      case "shadow_clone":
        this.castShadowClone();
        return;
      case "fan_of_blades":
        this.castFanOfBlades();
        return;
      case "whirlwind":
        this.castWhirlwind();
        return;
      case "ground_slam":
        this.castGroundSlam(angle);
        return;
      default: {
        const exhaustiveCheck: never = ability;
        throw new Error(`Unhandled ability: ${String(exhaustiveCheck)}`);
      }
    }
  }

  /** A dark copy of the player that stays put and copies every throw (performRanged). */
  private castShadowClone(): void {
    this.shadowClone?.destroy();
    getAudioManager(this)?.playSfx("dodge");
    const clone = this.add
      .sprite(this.player.x, this.player.y, this.player.texture.key, this.player.frame.name)
      .setDisplaySize(this.player.displayWidth, this.player.displayHeight)
      .setTint(0x6a4cff)
      .setAlpha(0.65)
      .setDepth(this.player.depth - 1);
    this.shadowClone = clone;
    this.flashRing(clone.x, clone.y, 24, 0x6a4cff);
    this.time.delayedCall(ABILITY_TUNING.shadowClone.durationMs, () => {
      if (this.shadowClone !== clone) return;
      this.shadowClone = null;
      this.tweens.add({ targets: clone, alpha: 0, duration: 200, onComplete: () => clone.destroy() });
    });
  }

  /** A ring of shurikens around the player: every one is a ranged hit. */
  private castFanOfBlades(): void {
    getAudioManager(this)?.playSfx("shoot");
    const count = ABILITY_TUNING.fanOfBlades.projectiles;
    for (let index = 0; index < count; index += 1) this.fireProjectile((index / count) * Math.PI * 2, this.player);
  }

  /** Spin in place: hits all around the player several times a second, at reduced move speed. */
  private castWhirlwind(): void {
    const tuning = ABILITY_TUNING.whirlwind;
    this.whirlwind?.remove();
    RunState.get().setModifiersFrom("ability:whirlwind", [{ stat: "moveSpeed", kind: "percent", value: tuning.moveSpeedPenalty, source: "ability:whirlwind" }]);
    const ticks = Math.round(tuning.durationMs / tuning.tickMs);
    let ticksLeft = ticks;
    this.whirlwind = this.time.addEvent({
      delay: tuning.tickMs,
      repeat: ticks - 1,
      callback: () => {
        ticksLeft -= 1;
        if (this.player.active) {
          getAudioManager(this)?.playSfx("slash");
          this.flashRing(this.player.x, this.player.y, tuning.radius, 0xb8f5ff);
          const damage = RunState.get().getStat("meleeDamage") * tuning.damageMultiplier;
          for (const enemy of this.enemiesNear(this.player.x, this.player.y, tuning.radius)) this.damageEnemy(enemy, damage, "melee", 60, this.player);
        }
        if (ticksLeft <= 0) this.endWhirlwind();
      },
    });
  }

  private endWhirlwind(): void {
    this.whirlwind = null;
    RunState.get().setModifiersFrom("ability:whirlwind", []);
  }

  /** Leap toward the aim, then slam: damage around the landing spot and a stun. */
  private castGroundSlam(angle: number): void {
    const tuning = ABILITY_TUNING.groundSlam;
    this.player.dash(this.time.now, angle, tuning.leapMs, tuning.leapSpeed);
    this.time.delayedCall(tuning.leapMs, () => {
      if (!this.player.active) return;
      const { x, y } = this.player;
      getAudioManager(this)?.playSfx("slashHeavy");
      this.feedback.shake(COMBAT_TUNING.shakeOnCrit.durationMs, COMBAT_TUNING.shakeOnCrit.intensity);
      this.flashRing(x, y, tuning.radius, 0xffe14d);
      const damage = RunState.get().getStat("meleeDamage") * tuning.damageMultiplier;
      for (const enemy of this.enemiesNear(x, y, tuning.radius)) {
        enemy.statuses.apply("stun");
        this.damageEnemy(enemy, damage, "melee", 160, { x, y });
      }
    });
  }

  private performMelee(step: ComboStep, angle: number): void {
    getAudioManager(this)?.playSfx(step.index === 2 ? "slashHeavy" : "slash");
    const reach = step.radius * 0.55;
    const fx = this.add
      .sprite(this.player.x + Math.cos(angle) * reach, this.player.y + Math.sin(angle) * reach, step.fxKey, 0)
      .setRotation(angle)
      .setDepth(12)
      .setScale(step.radius / 24);
    // An equipped weapon colors the slash by its rarity.
    const weapon = RunState.get().loadout.weapon;
    if (weapon !== null) fx.setTint(LOOT_STYLE.rarityColors[weapon.rarity]);
    fx.play(`${step.fxKey}-play`);
    fx.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => fx.destroy());

    const hitbox = { origin: { x: this.player.x, y: this.player.y }, facing: angle, arc: step.arc, radius: step.radius };
    const base = RunState.get().getStat("meleeDamage") * step.damageMultiplier;
    RunState.get().hooks.emit("onMeleeSwing", { comboIndex: step.index, x: this.player.x, y: this.player.y, damage: base });
    for (const child of [...this.enemies.getChildren()]) {
      if (!(child instanceof Enemy) || !child.active) continue;
      if (isInArc(hitbox, child, child.displayWidth / 3)) {
        this.damageEnemy(child, base, "melee", step.knockback, hitbox.origin);
        if (child.active && !(child instanceof Boss)) child.stagger(this.time.now, COMBAT_TUNING.melee.staggerMs);
      }
    }
    const tuning = COMBAT_TUNING.melee;
    if (tuning.parriesProjectiles) {
      this.enemyProjectiles.group.getChildren().forEach((child) => {
        if (child instanceof Projectile && child.active && isInArc(hitbox, child, 4)) child.despawn();
      });
    }
    // The combo's finisher: commit to three swings and the last one can't be punished.
    if (step.index === COMBO_FINISHER_INDEX) this.player.grantInvulnerability(this.time.now, tuning.finisherInvulnerabilityMs);
  }

  /** One player projectile from a point (the player, or the Shadow Clone). */
  private fireProjectile(shotAngle: number, from: { readonly x: number; readonly y: number }): void {
    const runState = RunState.get();
    this.playerProjectiles.fire({
      x: from.x + Math.cos(shotAngle) * 14,
      y: from.y + Math.sin(shotAngle) * 14,
      angle: shotAngle,
      speed: PROJECTILE_SPEED,
      damage: runState.getStat("rangedDamage"),
      textureKey: runState.getProjectileTextureKey(),
      lifetimeMs: COMBAT_TUNING.rangedProjectileLifetimeMs,
      now: this.time.now,
    });
  }

  private performRanged(angle: number): void {
    getAudioManager(this)?.playSfx("shoot");
    const runState = RunState.get();
    const combatRng = runState.rng.stream("combat");
    const clone = this.shadowClone;
    // The Shadow Clone throws every shot the player throws, aimed the same way.
    const fire = (shotAngle: number) => {
      this.fireProjectile(shotAngle, this.player);
      if (clone !== null && clone.active) this.fireProjectile(shotAngle, clone);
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
    if (this.debugFlags.oneHitKills) {
      enemy.takeDamage(enemy.currentHp);
      if (enemy instanceof Boss) EventBus.emit("boss-health", enemy.definition.id, 0, enemy.maxHp);
      this.killEnemy(enemy);
      return;
    }
    if (source !== "effect" && enemy.tryBlock()) {
      this.damageNumbers.show(enemy.x, enemy.y - enemy.displayHeight / 2, 0, "normal");
      getAudioManager(this)?.playSfx("hit");
      return;
    }
    // Effects (DoTs, explosions) never crit, so they cannot chain into crit-triggered talents.
    const critStats = source === "effect" ? { critChance: 0, critMultiplier: 1 } : runState.getStats();
    const roll = rollDamage(baseDamage, critStats, runState.rng.stream("combat"));
    const now = this.time.now;

    enemy.takeDamage(roll.amount);
    if (enemy instanceof Monster) enemy.alert(now);
    this.damageNumbers.show(enemy.x, enemy.y - enemy.displayHeight / 2, roll.amount, roll.isCrit ? "crit" : "normal");
    if (source !== "effect") {
      const push = knockbackVelocity(origin, enemy, knockback);
      enemy.applyKnockback(push.x, push.y, now, COMBAT_TUNING.enemyKnockbackMs);
      this.feedback.flash(enemy);
      this.feedback.hitStop(roll.isCrit ? COMBAT_TUNING.critHitStopMs : COMBAT_TUNING.hitStopMs);
      if (roll.isCrit) {
        this.feedback.shake(COMBAT_TUNING.shakeOnCrit.durationMs, COMBAT_TUNING.shakeOnCrit.intensity);
      }
      getAudioManager(this)?.playSfx(roll.isCrit ? "critHit" : "hit");
    }

    runState.incrementCounter("damageDealt", roll.amount);
    if (source !== "effect") runState.recordHit();
    runState.hooks.emit("onHit", {
      targetId: enemy.enemyId,
      damage: roll.amount,
      isCrit: roll.isCrit,
      source,
      x: enemy.x,
      y: enemy.y,
    });

    if (enemy instanceof Boss) EventBus.emit("boss-health", enemy.definition.id, enemy.currentHp, enemy.maxHp);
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
    this.dropPickups(enemy.x, enemy.y, "gold", lootRng.int(enemy.profile.goldDrop.min, enemy.profile.goldDrop.max));
    const isBoss = enemy instanceof Boss;
    const xp = enemy.profile.xp * (enemy.rank === "elite" ? BALANCE.rewards.eliteXpMultiplier : 1);
    this.dropPickups(enemy.x, enemy.y, "xp", xp);
    if (lootRng.chance(HEART_DROP_CHANCE)) this.dropPickups(enemy.x, enemy.y, "heart", 1);
    if (enemy.lootCarrier !== null) this.dropItems(runState.dropCarriedLoot(enemy.lootCarrier, enemy.x, enemy.y));
    if (isBoss) {
      runState.recordBossKill();
      EventBus.emit("boss-defeated", enemy.profile.id);
      this.enemyProjectiles.despawnAll();
      this.cameras.main.flash(300, 255, 255, 255);
    }
    if (enemy.affix === "explosive") {
      const { x, y } = enemy;
      this.telegraphCircle(x, y, 60, 450);
      this.time.delayedCall(450, () => this.damagePlayerInRadius(x, y, 60, 1, "explosive"));
    }
    runState.recordKill(enemy.rank === "elite");
    runState.hooks.emit("onKill", { targetId: enemy.enemyId, enemyId: enemy.profile.id, x: enemy.x, y: enemy.y });
  }

  private damagePlayer(amount: number, sourceId: string, from: { readonly x: number; readonly y: number }): void {
    if (this.gameOverTriggered || this.debugFlags.godMode) return;
    const now = this.time.now;
    if (this.player.isInvulnerable(now)) return;

    const runState = RunState.get();
    const before = runState.getHealth();
    runState.takeDamage(tierDamage(amount, runState.tier, runState.getFloor()), sourceId);
    this.player.grantInvulnerability(now, PLAYER_INVINCIBILITY_MS);

    const push = knockbackVelocity(from, this.player, 180);
    this.player.setVelocity(push.x, push.y);
    this.feedback.flash(this.player, 0xff4466, 120);
    this.feedback.hitStop(COMBAT_TUNING.playerHurtHitStopMs);
    this.feedback.shake(COMBAT_TUNING.shakeOnHurt.durationMs, COMBAT_TUNING.shakeOnHurt.intensity);
    this.damageNumbers.show(this.player.x, this.player.y - 16, before - runState.getHealth(), "player");
    getAudioManager(this)?.playSfx("playerHurt");

    if (runState.isDead()) this.onPlayerDied();
  }

  private onPlayerDied(): void {
    const runState = RunState.get();
    if (runState.getRevives() === 0 && getPlatform().canShowRewarded("revive")) {
      this.offerRevive();
      return;
    }
    runState.incrementCounter("deaths", 1);
    this.gameOverTriggered = true;
    this.player.setVelocity(0, 0);
    this.player.setTint(0x555566);
    this.tweens.add({ targets: this.player, alpha: 0.2, angle: 90, duration: COMBAT_TUNING.playerDeathDelayMs });
    this.time.delayedCall(COMBAT_TUNING.playerDeathDelayMs, () => void this.handleGameOver(false));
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
    if (enemy.isStaggered(this.time.now)) return;
    this.damagePlayer(getEnemyDamage(RunState.get().getFloor(), enemy.getDamage()), enemy.profile.id, enemy);
  }

  private onEnemyProjectileHit(projectileBody: Parameters<Phaser.Types.Physics.Arcade.ArcadePhysicsCallback>[0]): void {
    const projectile = toGameObject(projectileBody);
    if (!(projectile instanceof Projectile) || !projectile.active) return;
    if (this.player.isInvulnerable(this.time.now)) return;
    projectile.despawn();
    this.damagePlayer(projectile.damage, "projectile", projectile);
  }

  // ---- CombatScene (used by Monster AI) --------------------------------------

  telegraphCircle(x: number, y: number, radius: number, durationMs: number): void {
    const color = this.settings.highContrastTelegraphs ? 0xffffff : 0xff4466;
    const circle = this.add
      .circle(x, y, radius, color, 0.12)
      .setStrokeStyle(this.settings.highContrastTelegraphs ? 4 : 2, color, 0.9)
      .setDepth(3);
    this.tweens.add({ targets: circle, fillAlpha: 0.35, duration: durationMs, onComplete: () => circle.destroy() });
  }

  telegraphLine(x: number, y: number, angle: number, length: number, durationMs: number): void {
    const line = this.add
      .rectangle(x, y, length, 18, 0xff4466, 0.18)
      .setOrigin(0, 0.5)
      .setRotation(angle)
      .setStrokeStyle(1, 0xff4466, 0.8)
      .setDepth(3);
    this.tweens.add({ targets: line, fillAlpha: 0.4, duration: durationMs, onComplete: () => line.destroy() });
  }

  chaseAngle(enemy: Enemy, role: ChaseRole): number {
    const player = this.player;
    const direct = Phaser.Math.Angle.Between(enemy.x, enemy.y, player.x, player.y);
    const grid = this.navGrid;
    if (grid === null) return direct;
    const velocity = player.body instanceof Phaser.Physics.Arcade.Body ? player.body.velocity : { x: 0, y: 0 };
    const target = chaseTarget(role, enemy, player, velocity, WORLD_TILE_SIZE);
    // Nothing in the way: walk straight at the target, no tile-by-tile zigzag.
    if (grid.clearLine(enemy, target, WORLD_TILE_SIZE)) return Phaser.Math.Angle.Between(enemy.x, enemy.y, target.x, target.y);
    const tileOf = (point: { readonly x: number; readonly y: number }): GridPoint => ({
      x: Math.floor(point.x / WORLD_TILE_SIZE),
      y: Math.floor(point.y / WORLD_TILE_SIZE),
    });
    const from = tileOf(enemy);
    const playerTile = tileOf(player);
    const goal = grid.nearestWalkable(tileOf(target)) ?? playerTile;
    // A target cut off by walls (an ambush point past a locked door) falls back to the player's tile.
    const step = grid.nextStep(from, goal, this.time.now) ?? grid.nextStep(from, playerTile, this.time.now);
    if (step === null) return direct;
    return Phaser.Math.Angle.Between(enemy.x, enemy.y, (step.x + 0.5) * WORLD_TILE_SIZE, (step.y + 0.5) * WORLD_TILE_SIZE);
  }

  damagePlayerInRadius(x: number, y: number, radius: number, damage: number, sourceId: string): void {
    this.flashRingOnce(x, y, radius);
    if (Phaser.Math.Distance.Between(x, y, this.player.x, this.player.y) <= radius) {
      this.damagePlayer(damage, sourceId, { x, y });
    }
  }

  private flashRingOnce(x: number, y: number, radius: number): void {
    const ring = this.add.circle(x, y, radius, 0xff4466, 0.25).setDepth(11);
    this.tweens.add({ targets: ring, alpha: 0, duration: 220, onComplete: () => ring.destroy() });
  }

  fireEnemyProjectile(from: Enemy, angle: number, config: EnemyProjectileConfig, origin?: { readonly x: number; readonly y: number }): void {
    getAudioManager(this)?.playSfx("enemyShoot");
    this.enemyProjectiles.fire({
      x: origin?.x ?? from.x,
      y: origin?.y ?? from.y,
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

  // ---- Builds: talents, pickups, statuses, effects -------------------------

  private openModal(): void {
    this.modalOpen = true;
    this.player.setVelocity(0, 0);
    this.syncFreeze();
  }

  private onModalClosed = (): void => {
    this.modalOpen = false;
    this.syncFreeze();
  };

  isGameplayFrozen(): boolean {
    return this.frozenAt !== null;
  }

  /**
   * Freeze the world while the pause menu or a modal (talents, revive) is open, and thaw it once
   * none is: physics, tweens (boss slams), timers (delayed explosions) and enemy AI. On thaw every
   * enemy's timers move on by the time spent frozen, so attacks carry on where they stopped.
   */
  private syncFreeze(): void {
    const shouldFreeze = this.paused || this.modalOpen;
    if (shouldFreeze === (this.frozenAt !== null)) return;
    const now = this.game.loop.time;
    if (shouldFreeze) {
      this.frozenAt = now;
      this.physics.pause();
      this.tweens.pauseAll();
      this.time.paused = true;
      return;
    }
    const frozenFor = now - (this.frozenAt ?? now);
    this.frozenAt = null;
    this.physics.resume();
    this.tweens.resumeAll();
    this.time.paused = false;
    for (const child of this.enemies.getChildren()) {
      if (child instanceof Enemy) child.shiftTime(frozenFor);
    }
    if (this.encounter !== null) this.encounter.nextReinforcementAt += frozenFor;
  }

  /** A talent point was spent: resubscribe effect talents, and put a newly learned ability on its button. */
  private onTalentsChanged = (): void => {
    const runState = RunState.get();
    this.talentRuntime?.sync(runState.getTalentTree(), runState.getTalentBuild());
    const hasAbilityButton = this.player.cooldowns(this.time.now).ability !== null;
    if (hasAbilityButton !== (runState.getAbility() !== null)) this.syncAbility();
  };

  /** Split an amount into a few pickups scattered around a point. */
  private dropPickups(x: number, y: number, kind: PickupKind, amount: number): void {
    if (amount <= 0) return;
    const pieces = kind === "heart" || kind === "potion" ? 1 : Math.min(5, amount);
    const spawnRng = RunState.get().rng.stream("loot");
    let remaining = amount;
    for (let index = 0; index < pieces; index += 1) {
      const value = index === pieces - 1 ? remaining : Math.floor(amount / pieces);
      remaining -= value;
      const angle = spawnRng.float(0, Math.PI * 2);
      const distance = spawnRng.float(4, 18);
      this.pickups.spawn(x + Math.cos(angle) * distance, y + Math.sin(angle) * distance, kind, value);
    }
  }

  // ---- Gear on the ground --------------------------------------------------

  private onLootDropped = (items: readonly FallenItem[]): void => {
    this.dropItems(items);
  };

  /** Gear falls where its carrier died, hopping a little way out (several items fan out). */
  private dropItems(items: readonly FallenItem[]): void {
    if (items.length === 0) return;
    const rng = RunState.get().rng.stream("loot");
    const style = LOOT_STYLE.world;
    items.forEach((fallen, index) => {
      const angle = rng.float(0, Math.PI * 2) + (index * Math.PI * 2) / items.length;
      const target = this.insideRoom(fallen.x, fallen.y, fallen.x + Math.cos(angle) * style.popDistance, fallen.y + Math.sin(angle) * style.popDistance);
      this.worldItems.push(new WorldItem(this, fallen.item, fallen.x, fallen.y, target.x, target.y));
    });
    const best = items.some((fallen) => fallen.item.rarity === "legendary" || fallen.item.rarity === "epic");
    getAudioManager(this)?.playSfx(best ? "medalLegendary" : "medalRare");
  }

  /** A point near (fromX, fromY) kept a tile and a half inside the room's walls, so gear never lands in one. */
  private insideRoom(fromX: number, fromY: number, toX: number, toY: number): { x: number; y: number } {
    const room = this.floor.roomAt(fromX, fromY);
    if (room === undefined) return { x: fromX, y: fromY };
    const rect = this.floor.roomRect(room);
    const margin = 24;
    return {
      x: Phaser.Math.Clamp(toX, rect.x + margin, rect.x + rect.width - margin),
      y: Phaser.Math.Clamp(toY, rect.y + margin, rect.y + rect.height - margin),
    };
  }

  /** Walk over gear to pick it up; the mouse (or standing next to it) shows its stats. */
  private updateWorldItems(): void {
    const now = this.time.now;
    const runState = RunState.get();
    for (let index = this.worldItems.length - 1; index >= 0; index -= 1) {
      const worldItem = this.worldItems[index];
      if (worldItem === undefined || !worldItem.canPickUp(now)) continue;
      const distance = Phaser.Math.Distance.Between(worldItem.x, worldItem.restY, this.player.x, this.player.y);
      if (distance > LOOT_STYLE.world.pickupDistance) continue;
      this.worldItems.splice(index, 1);
      if (this.hoveredItem === worldItem) this.setHoveredItem(null);
      runState.pickUpItem(worldItem.item);
      this.tweens.add({
        targets: worldItem,
        x: this.player.x,
        y: this.player.y - 8,
        scale: 0.4,
        alpha: 0,
        duration: 160,
        onComplete: () => worldItem.destroy(),
      });
    }
    this.setHoveredItem(this.findHoveredItem());
  }

  private findHoveredItem(): WorldItem | null {
    const style = LOOT_STYLE.world;
    const pointer = this.input.activePointer;
    const camera = this.cameras.main;
    const usePointer = !pointer.wasTouch && pointer.x > 0 && pointer.y > 0;
    const world = usePointer ? camera.getWorldPoint(pointer.x, pointer.y) : null;
    let nearest: WorldItem | null = null;
    let nearestDistance = Number.POSITIVE_INFINITY;
    for (const worldItem of this.worldItems) {
      const fromPointer = world === null ? Number.POSITIVE_INFINITY : Phaser.Math.Distance.Between(world.x, world.y, worldItem.x, worldItem.y);
      const fromPlayer = Phaser.Math.Distance.Between(this.player.x, this.player.y, worldItem.x, worldItem.restY);
      const distance = fromPointer <= style.hoverRadius ? fromPointer : fromPlayer <= style.nearRadius ? fromPlayer + style.hoverRadius : Number.POSITIVE_INFINITY;
      if (distance < nearestDistance) {
        nearest = worldItem;
        nearestDistance = distance;
      }
    }
    return nearest;
  }

  /** Tell UIScene which item to describe, at its screen point. */
  private setHoveredItem(worldItem: WorldItem | null): void {
    if (worldItem === null) {
      if (this.hoveredItem !== null) EventBus.emit("item-hover", null, 0, 0);
      this.hoveredItem = null;
      return;
    }
    this.hoveredItem = worldItem;
    const camera = this.cameras.main;
    const screenX = (worldItem.x - camera.worldView.x) * camera.zoom;
    const screenY = (worldItem.y - camera.worldView.y) * camera.zoom;
    EventBus.emit("item-hover", worldItem.item, screenX, screenY);
  }

  private updatePickups(deltaMs: number): void {
    const radius = RunState.get().getStat("pickupRadius");
    this.pickups.update((pickup) => {
      const pull = pickup.kind === "xp" ? Math.max(radius, XP_BASE_MAGNET) : radius;
      if (!pickup.pullToward(this.player.x, this.player.y, pull, deltaMs)) return false;
      this.collectPickup(pickup);
      return true;
    });
  }

  private collectPickup(pickup: Pickup): void {
    const runState = RunState.get();
    switch (pickup.kind) {
      case "gold":
        runState.addGold(pickup.amount);
        getAudioManager(this)?.playSfx("coin");
        break;
      case "xp": {
        const levels = runState.addXp(pickup.amount);
        if (levels > 0) this.announceLevelUp();
        break;
      }
      case "heart":
        runState.heal(pickup.amount);
        getAudioManager(this)?.playSfx("heal");
        break;
      case "potion":
        runState.heal(pickup.amount * 2);
        break;
      default: {
        const exhaustiveCheck: never = pickup.kind;
        throw new Error(`Unhandled pickup: ${String(exhaustiveCheck)}`);
      }
    }
    runState.incrementCounter("pickupsCollected", 1);
    runState.hooks.emit("onPickup", { kind: pickup.kind, amount: pickup.amount });
  }

  /** Big floating text in the world (victory, endless floors). */
  private announceBanner(x: number, y: number, message: string, color: string): void {
    const text = this.add
      .text(x, y, message, { fontFamily: "monospace", fontSize: "14px", color, stroke: "#000000", strokeThickness: 4 })
      .setOrigin(0.5, 1)
      .setDepth(210);
    this.tweens.add({ targets: text, y: y - 30, alpha: 0, delay: 1800, duration: 1200, onComplete: () => text.destroy() });
  }

  private announceLevelUp(): void {
    getAudioManager(this)?.playSfx("levelUp");
    const text = this.add
      .text(this.player.x, this.player.y - 28, `LEVEL UP!  [${isTouchDevice() ? "T" : keyCodeToLabel(this.settings.keybindings.talents)}] talents`, {
        fontFamily: "monospace",
        fontSize: "11px",
        color: "#00d4aa",
        stroke: "#000000",
        strokeThickness: 3,
      })
      .setOrigin(0.5, 1)
      .setDepth(210);
    this.tweens.add({ targets: text, y: text.y - 24, alpha: 0, duration: 1400, onComplete: () => text.destroy() });
  }

  private updateStatuses(deltaMs: number): void {
    const effectScale = effectDamageScale(RunState.get().getFloor());
    for (const child of [...this.enemies.getChildren()]) {
      if (!(child instanceof Enemy) || !child.active) continue;
      for (const tick of child.statuses.tick(deltaMs)) {
        this.damageEnemy(child, tick.damage * effectScale, "effect", 0, child);
        if (!child.active) break;
      }
      if (!child.active || child.tintFill) continue;
      const tinted = STATUS_KINDS_BY_PRIORITY.find((kind) => child.statuses.has(kind));
      if (tinted !== undefined) child.setTint(STATUS_TINTS[tinted]);
      else if (child.isTinted && child.rank === "normal") child.clearTint();
    }
  }

  private enemiesNear(x: number, y: number, radius: number): Enemy[] {
    return this.enemies
      .getChildren()
      .filter((child): child is Enemy => child instanceof Enemy && child.active)
      .filter((enemy) => Phaser.Math.Distance.Between(x, y, enemy.x, enemy.y) <= radius);
  }

  private findEnemy(enemyId: string): Enemy | undefined {
    return this.enemies.getChildren().find((child): child is Enemy => child instanceof Enemy && child.enemyId === enemyId);
  }

  private createGameplayEffects(): GameplayEffects {
    return {
      rng: RunState.get().rng.stream("combat"),
      damageInRadius: (x, y, radius, amount, scaleWithFloor = true) => {
        this.flashRing(x, y, radius, 0xff8a3d);
        const scaled = scaleWithFloor ? amount * effectDamageScale(RunState.get().getFloor()) : amount;
        for (const enemy of this.enemiesNear(x, y, radius)) this.damageEnemy(enemy, scaled, "effect", 0, { x, y });
      },
      damageTarget: (targetId, amount) => {
        const enemy = this.findEnemy(targetId);
        if (enemy !== undefined && enemy.active && amount > 0) this.damageEnemy(enemy, amount, "effect", 0, enemy);
      },
      targetHasStatus: (targetId, kind) => {
        const statuses = this.findEnemy(targetId)?.statuses;
        if (statuses === undefined) return false;
        return kind === undefined ? statuses.hasAny() : statuses.has(kind);
      },
      applyStatus: (targetId, kind, stacks) => this.findEnemy(targetId)?.statuses.apply(kind, stacks),
      applyStatusInRadius: (x, y, radius, kind, stacks) => {
        this.flashRing(x, y, radius, STATUS_TINTS[kind]);
        for (const enemy of this.enemiesNear(x, y, radius)) enemy.statuses.apply(kind, stacks);
      },
      chainLightning: (fromTargetId, jumps, damage) => {
        let from = this.findEnemy(fromTargetId);
        const hit = new Set<string>([fromTargetId]);
        for (let jump = 0; jump < jumps && from !== undefined; jump += 1) {
          const origin = from;
          const next = this.enemiesNear(origin.x, origin.y, 140).find((enemy) => !hit.has(enemy.enemyId));
          if (next === undefined) break;
          hit.add(next.enemyId);
          this.drawBolt(origin.x, origin.y, next.x, next.y);
          this.damageEnemy(next, damage, "effect", 0, origin);
          from = next;
        }
      },
      healPlayer: (amount) => RunState.get().heal(amount),
      addShield: (amount) => RunState.get().addShield(amount),
      addGold: (amount) => RunState.get().addGold(amount),
      resetRangedCooldown: () => this.player.resetRangedCooldown(),
      playerPosition: () => ({ x: this.player.x, y: this.player.y }),
    };
  }

  private flashRing(x: number, y: number, radius: number, color: number): void {
    const ring = this.add.circle(x, y, radius, color, 0.18).setStrokeStyle(2, color, 0.8).setDepth(11);
    this.tweens.add({ targets: ring, alpha: 0, duration: 260, onComplete: () => ring.destroy() });
  }

  private drawBolt(fromX: number, fromY: number, toX: number, toY: number): void {
    const bolt = this.add.line(0, 0, fromX, fromY, toX, toY, 0x8ad4ff).setOrigin(0, 0).setLineWidth(2).setDepth(11);
    this.tweens.add({ targets: bolt, alpha: 0, duration: 180, onComplete: () => bolt.destroy() });
  }

  // ---- Tutorial (first run only) ---------------------------------------------------

  private tutorialProgress(step: TutorialStep): void {
    EventBus.emit("tutorial-progress", step);
  }

  private updateTutorial(actions: readonly PlayerAction[]): void {
    if (Phaser.Math.Distance.Between(this.player.x, this.player.y, this.tutorialStart.x, this.tutorialStart.y) > 60) {
      this.tutorialProgress("move");
    }
    for (const action of actions) {
      if (action.kind === "melee" || action.kind === "ranged") this.tutorialProgress("attack");
      else if (action.kind === "dodge") this.tutorialProgress("dodge");
    }
    if (RunState.get().getGold() > 0) this.tutorialProgress("pickup");
    if (RunState.get().getCurrentRoomId() !== RunState.get().getFloorPlan().startRoomId) this.tutorialProgress("door");
  }

  private onTutorialFinished = (): void => {
    this.tutorialActive = false;
    MetaState.get().setTutorialDone(true);
  };

  // ---- Rewarded revive ------------------------------------------------------------

  private offerRevive(): void {
    this.openModal();
    this.player.setTint(0x555566);
    getPlatform().gameplayStop();
    EventBus.emit("revive-offered");
  }

  private onReviveChosen = (accepted: boolean): void => {
    if (!accepted) {
      this.finishDeath();
      return;
    }
    EventBus.emit("revive-ad-playing");
    Analytics.track("ad_shown", { placement: "revive" });
    void getPlatform()
      .showRewardedAd("revive")
      .then((result) => {
        if (result !== "completed" || !RunState.get().revive()) {
          this.finishDeath();
          return;
        }
        Analytics.track("ad_completed", { placement: "revive" });
        this.player.clearTint();
        this.player.grantInvulnerability(this.time.now, 2500);
        this.enemyProjectiles.despawnAll();
        getPlatform().gameplayStart();
        EventBus.emit("revive-resolved");
        this.onModalClosed();
      });
  };

  private finishDeath(): void {
    const runState = RunState.get();
    EventBus.emit("revive-resolved");
    this.modalOpen = false;
    this.syncFreeze();
    runState.incrementCounter("deaths", 1);
    this.gameOverTriggered = true;
    this.player.setVelocity(0, 0);
    this.tweens.add({ targets: this.player, alpha: 0.2, angle: 90, duration: COMBAT_TUNING.playerDeathDelayMs });
    this.time.delayedCall(COMBAT_TUNING.playerDeathDelayMs, () => void this.handleGameOver(false));
  }

  // ---- Debug (dev and e2e builds only: debug overlay and window.__TEST__) ----
  // Every command marks the run as a debug run, so it is never submitted.

  private debugFlags = { godMode: false, oneHitKills: false };

  private debugTouch(): RunState {
    const runState = RunState.get();
    runState.markDebugUsed();
    return runState;
  }

  debugInfo(): {
    readonly godMode: boolean;
    readonly oneHitKills: boolean;
    readonly physicsDebug: boolean;
    readonly enemies: number;
    readonly entities: number;
  } {
    return {
      ...this.debugFlags,
      physicsDebug: this.physics.world.drawDebug,
      enemies: this.aliveEnemies(),
      entities: this.children.length,
    };
  }

  debugPlayerPosition(): { readonly x: number; readonly y: number } {
    return { x: this.player.x, y: this.player.y };
  }

  debugSetGodMode(enabled: boolean): void {
    this.debugTouch();
    this.debugFlags.godMode = enabled;
  }

  debugSetOneHitKills(enabled: boolean): void {
    this.debugTouch();
    this.debugFlags.oneHitKills = enabled;
  }

  /** Show Arcade bodies (hitboxes) and velocities. Returns the new state. */
  debugTogglePhysicsDebug(): boolean {
    const world = this.physics.world;
    world.drawDebug = !world.drawDebug;
    if (world.drawDebug && !world.debugGraphic) world.createDebugGraphic();
    world.debugGraphic?.clear();
    world.debugGraphic?.setVisible(world.drawDebug);
    return world.drawDebug;
  }

  /** Move the player to the centre of a room. Returns false if the room does not exist. */
  debugTeleport(roomId: string): boolean {
    const room = RunState.get().getFloorPlan().rooms.find((candidate) => candidate.id === roomId);
    if (room === undefined) return false;
    this.debugTouch();
    const center = this.floor.roomCenter(room);
    this.player.setPosition(center.x, center.y);
    return true;
  }

  /** Kill every active enemy through the normal kill path (score, loot, hooks). */
  debugKillAll(): number {
    this.debugTouch();
    const targets = this.enemies.getChildren().filter((child): child is Enemy => child instanceof Enemy && child.active);
    for (const enemy of targets) {
      enemy.takeDamage(enemy.currentHp);
      this.killEnemy(enemy);
    }
    return targets.length;
  }

  /** Spawn an enemy or boss next to the player. Bosses from other floors are loaded first. */
  async debugSpawn(id: string): Promise<boolean> {
    this.debugTouch();
    const x = this.player.x + 80;
    const y = this.player.y;
    if (ALL_ENEMY_PROFILES[id] !== undefined) return this.spawnEnemy(id, x, y, "normal") !== null;
    const boss = getBoss(id);
    if (boss === undefined) return false;
    await new Promise<void>((resolve) => {
      preloadBoss(this, boss);
      this.load.once(Phaser.Loader.Events.COMPLETE, () => resolve());
      this.load.start();
    });
    createBossAnimations(this);
    this.spawnBoss(id, x, y - 40);
    return true;
  }

  debugGrantGold(amount: number): void {
    this.debugTouch().addGold(amount);
  }

  debugGrantXp(amount: number): void {
    if (this.debugTouch().addXp(amount) > 0) this.announceLevelUp();
  }

  debugSpendTalent(nodeId: string, choiceId?: string): boolean {
    return this.debugTouch().spendTalentPoint(nodeId, choiceId);
  }

  debugGrantTalentPoints(count: number): void {
    const runState = this.debugTouch();
    for (let point = 0; point < count; point += 1) runState.addTalentPoint();
  }


  /** Equip a made-up item for the rest of this run only (never saved to the profile). */
  debugEquipItem(baseId: string, rarity: Rarity = "legendary", itemLevel = 100): boolean {
    const base = getItemBase(baseId);
    if (base === undefined) return false;
    const runState = this.debugTouch();
    runState.equipForRun({ id: `debug-${baseId}`, baseId, slot: base.slot, rarity, itemLevel: Math.max(1, Math.floor(itemLevel)), quality: 0.5, extras: [] });
    return true;
  }

  /** Drop a made-up item next to the player (debug: it can be picked up but never banks). */
  debugDropItem(baseId: string, rarity: Rarity = "legendary", itemLevel = 100): boolean {
    const base = getItemBase(baseId);
    if (base === undefined) return false;
    this.debugTouch();
    const unique = base.unique !== undefined;
    const supply = base.unique?.supply;
    const extras: ItemRoll["extras"] = rarity === "common" || unique ? [] : [{ line: "critChance", quality: 0.5 }];
    const level = Math.max(1, Math.floor(itemLevel));
    const item: ItemRoll =
      supply !== undefined
        ? { baseId, slot: base.slot, rarity: "mythic", itemLevel: level, quality: 0.5, extras, mythic: { serial: 1, supply } }
        : { baseId, slot: base.slot, rarity: unique ? "legendary" : rarity, itemLevel: level, quality: 0.5, extras };
    this.dropItems([{ item, x: this.player.x + 40, y: this.player.y }]);
    return true;
  }

  /** Jump forward to a later floor of the same run (floors are generated from the run seed). */
  debugJumpToFloor(floor: number): boolean {
    const runState = this.debugTouch();
    if (!Number.isInteger(floor) || floor <= runState.getFloor() || floor > MAX_FLOOR) return false;
    while (runState.getFloor() < floor) runState.advanceFloor();
    const data: DungeonSceneData = { runId: this.runId, continueRun: true };
    this.scene.restart(data);
    return true;
  }

  /** Start a fresh offline run on a chosen seed with the same hero (no submission). */
  debugRestartWithSeed(seed: string): void {
    const data: DungeonSceneData = { runId: null, seed, heroId: RunState.get().hero.id, mode: "standard", tier: RunState.get().tier, spec: RunState.get().spec };
    this.scene.restart(data);
  }

  /** Drop the player to 0 HP through the normal death path (revive offer, then game over). */
  debugKillPlayer(): void {
    const runState = this.debugTouch();
    if (this.gameOverTriggered) return;
    this.debugFlags.godMode = false;
    runState.takeDamage(runState.getHealth() + runState.getShield(), "debug");
    if (runState.isDead()) this.onPlayerDied();
  }

  /** Internal flags for debugging stuck states. */
  debugState(): Record<string, unknown> {
    return {
      modalOpen: this.modalOpen,
      paused: this.paused,
      physicsPaused: this.physics.world.isPaused,
      floorOverlayVisible: this.floorOverlayVisible,
      gameOverTriggered: this.gameOverTriggered,
      encounter:
        this.encounter === null
          ? null
          : { room: this.encounter.room.id, spawning: this.encounter.spawning, reserve: this.encounter.reserve.length },
      ability: RunState.get().getAbility(),
      pickups: this.pickups.liveCount,
      debugRun: RunState.get().isDebugRun(),
      ...this.debugFlags,
    };
  }

  /** Trigger every interactable in the current room (chest, shop, portal). */
  debugInteract(): void {
    this.debugTouch();
    for (const interactable of [...this.interactables]) interactable.onInteract();
  }

  // ---- Run end ---------------------------------------------------------------

  private async handleGameOver(victory: boolean): Promise<void> {
    if (this.scene.isActive("GameOverScene")) return;
    this.gameOverTriggered = true;
    getAudioManager(this)?.stopMusic();

    const runState = RunState.get();
    let rank: number | null = null;

    let soulsEarned = 0;
    let drops: GameOverData["drops"] = [];
    let mythicsOnHold: GameOverData["mythicsOnHold"] = [];
    let officialScore = runState.getScore();
    const runId = runState.getRunId();
    // The last clear has to reach the server before the log that claims it.
    await runState.flushCheckpoints();
    // Debug runs and runs that lost a checkpoint would fail validation; never submit them.
    if (runId !== null && runState.isRanked()) {
      try {
        const response = await getPlatform().submitRun(runId, runState.toRunLog());
        if (response !== null) {
          rank = response.rank;
          officialScore = response.score;
          soulsEarned = response.soulsEarned;
          drops = response.drops;
          mythicsOnHold = response.mythicsOnHold;
          MetaState.get().setSouls(response.souls);
          MetaState.get().addItems(response.drops);
          if (response.mythicsOnHold.length > 0) {
            const grantAt = new Date(Date.now() + BALANCE.loot.mythicHoldHours * 60 * 60 * 1000).toISOString();
            MetaState.get().addMythicsOnHold(response.mythicsOnHold, grantAt);
          }
          if (response.maxTier !== undefined) MetaState.get().setMaxTier(response.maxTier);
        }
      } catch (error) {
        // Never block the transition on a failed submission.
        console.warn("Run submission failed", error);
      }
    }
    MetaState.get().recordRunEnd(officialScore, 0);

    Analytics.track(victory ? "run_end" : "death", {
      floor: runState.getFloor(),
      room: runState.getCurrentRoomId(),
      score: officialScore,
      hero: runState.hero.id,
    });
    if (!victory) Analytics.track("run_end", { floor: runState.getFloor(), score: officialScore, durationMs: Math.round(runState.getElapsedMs()), victory: false });
    Analytics.flush();
    getPlatform().gameplayStop();
    EventBus.emit("game-over", officialScore, rank);
    const data: GameOverData = {
      score: officialScore,
      rank,
      victory,
      soulsEarned,
      runId,
      drops,
      mythicsOnHold,
      heroId: runState.hero.id,
      mode: this.mode,
    };
    this.scene.start("GameOverScene", data);
  }

  /** Gear changed mid-run (Armory in the pause menu, or debug): re-subscribe item effects. */
  private onLoadoutChanged = (): void => {
    this.itemRuntime?.equip(RunState.get().loadout);
  };

  private pauseRun(): void {
    this.paused = true;
    this.syncFreeze();
    EventBus.emit("pause-requested");
  }

  /** The site hid the game (the player opened another page): pause a live run so it waits for them. */
  private onGameHidden = (): void => {
    if (this.paused || this.floorOverlayVisible || this.gameOverTriggered || this.modalOpen) return;
    this.pauseRun();
  };

  private onPauseResume = (): void => {
    this.paused = false;
    this.syncFreeze();
  };

  private onPauseQuit = (): void => {
    this.gameOverTriggered = true;
    void this.handleGameOver(false);
  };

  update(time: number, delta: number) {
    this.actions = mergeActionFrames([this.readKeyboardFrame(), this.gamepad.read(this.input.gamepad), touchInput.frame()]);
    if (this.floorOverlayVisible || this.gameOverTriggered || this.modalOpen || this.paused) this.setHoveredItem(null);
    if (this.floorOverlayVisible || this.gameOverTriggered || this.modalOpen) return;

    if (this.actions.pausePressed) {
      this.pauseRun();
      return;
    }

    if (this.actions.talentsPressed) {
      this.openModal();
      EventBus.emit("talents-opened");
      return;
    }
    if (this.paused) return;

    this.keepPlayerInside();
    const input = this.readInput();
    const actions = this.player.step(time, input, RunState.get().getStats());
    for (const action of actions) this.resolveAction(action);
    if (this.tutorialActive) this.updateTutorial(actions);

    this.updateRooms();
    this.updateInteractables();
    this.updatePickups(delta);
    this.updateWorldItems();
    this.updateStatuses(delta);

    const bounds = this.physics.world.bounds;
    this.playerProjectiles.cull(bounds);
    this.enemyProjectiles.cull(bounds);
  }
}

