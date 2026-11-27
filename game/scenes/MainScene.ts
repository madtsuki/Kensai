import * as Phaser from "phaser";
import type {} from "../phaserExtensions";
import { EventBus } from "../EventBus";
import { GameState } from "../state/GameState";
import { ApiService } from "../services/ApiService";
import type { MainSceneData } from "./startRun";
import {
  PROJECTILE_SPEED,
  PLAYER_INVINCIBILITY_MS,
} from "../config/gameplay";
import { ENEMY_SPAWN_INTERVAL_MS } from "../config/scoring";
import { getEnemyHpForRound, getSpawnCountForRound } from "../config/rounds";
import {
  getHeroProfile,
  PLAYER_CHARACTER_ID,
  DEFAULT_HERO_PROFILE,
} from "../config/profiles/heroes";
import { pickWeightedMonster } from "../config/profiles/enemies/spawn";
import { Enemy } from "../entities/Enemy";
import {
  getPlayerSpeedMultiplier,
  getShootChances,
} from "../talents/TalentEffects";
import { getSettings } from "@/lib/settings";
import { getAudioManager } from "../services/AudioManager";

export class MainScene extends Phaser.Scene {
  private map!: Phaser.Tilemaps.Tilemap;
  /** Exposed for Monster AI (SceneWithPlayer) */
  player!: Phaser.Physics.Arcade.Sprite;
  private heroProfile!: import("../config/profiles/types").HeroProfile;
  private projectiles!: Phaser.Physics.Arcade.Group;
  private enemies!: Phaser.Physics.Arcade.Group;
  private moveKeys!: {
    up: Phaser.Input.Keyboard.Key;
    down: Phaser.Input.Keyboard.Key;
    left: Phaser.Input.Keyboard.Key;
    right: Phaser.Input.Keyboard.Key;
  };
  private shootKey!: Phaser.Input.Keyboard.Key;
  private pauseKey!: Phaser.Input.Keyboard.Key;
  private lastFacingDirection: { vx: number; vy: number } = { vx: 0, vy: 1 };
  private gameOverTriggered = false;
  private invincibleUntil = 0;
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
  }

  create() {
    this.cameras.main.setBackgroundColor("#0a0a0f");
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());

    // Reset scene state (persists across retry when Phaser reuses the scene instance)
    this.gameOverTriggered = false;
    this.invincibleUntil = 0;
    this.roundOverlayVisible = false;
    this.paused = false;

    this.setupInput();

    this.heroProfile = getHeroProfile(PLAYER_CHARACTER_ID) ?? DEFAULT_HERO_PROFILE;
    GameState.reset(this.heroProfile, this.sessionId);

    // Load tilemap
    this.map = this.make.tilemap({ key: "map" });
    const tileset = this.map.addTilesetImage("TilesetField", "TilesetField");
    if (!tileset) {
      throw new Error("Failed to add TilesetField tileset");
    }
    const groundLayer = this.map.createLayer("Tile Layer 1", tileset, 0, 0);
    if (groundLayer) {
      groundLayer.setScrollFactor(1);
    }

    // World bounds from fixed map
    const mapWidthPx = this.map.widthInPixels;
    const mapHeightPx = this.map.heightInPixels;
    this.physics.world.setBounds(0, 0, mapWidthPx, mapHeightPx);

    // Player (Boy character with animations) - spawn at center of map
    this.player = this.physics.add.sprite(
      mapWidthPx / 2,
      mapHeightPx / 2,
      "player-idle",
      0
    );

    // Camera follows player with bounds
    this.cameras.main.setBounds(0, 0, mapWidthPx, mapHeightPx);
    this.cameras.main.startFollow(this.player, true, 0.08, 0.08);
    this.player.setDisplaySize(32, 32);
    this.player.setCollideWorldBounds(true);

    // Projectiles group
    this.projectiles = this.physics.add.group({
      classType: Phaser.Physics.Arcade.Image,
      runChildUpdate: false,
    });

    // Enemies group (Monster entities use preUpdate for AI)
    this.enemies = this.physics.add.group({
      classType: Phaser.Physics.Arcade.Sprite,
      runChildUpdate: true,
    });

    // Collisions: projectiles hit enemies
    this.physics.add.overlap(
      this.projectiles,
      this.enemies,
      (obj1, obj2) => this.hitEnemy(obj1, obj2),
      undefined,
      this
    );

    // Collisions: enemies damage player on touch
    this.physics.add.overlap(
      this.enemies,
      this.player,
      (enemyBody) => this.playerHitByEnemy(enemyBody),
      undefined,
      this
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

  private setupInput() {
    const settings = getSettings();
    const kb = settings.keybindings;

    this.moveKeys = {
      up: this.input.keyboard!.addKey(kb.moveUp),
      down: this.input.keyboard!.addKey(kb.moveDown),
      left: this.input.keyboard!.addKey(kb.moveLeft),
      right: this.input.keyboard!.addKey(kb.moveRight),
    };
    this.shootKey = this.input.keyboard!.addKey(kb.shoot);
    this.pauseKey = this.input.keyboard!.addKey(kb.pause);

    // Focus canvas on click so keyboard input works reliably
    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      if (this.roundOverlayVisible) return;
      if (settings.aimMode === "aim" && pointer.leftButtonDown()) {
        this.shoot();
      }
      this.scale.canvas?.setAttribute("tabindex", "0");
      this.scale.canvas?.focus();
    });
  }

  private getWalkAnimForDirection(vx: number, vy: number): string {
    if (Math.abs(vy) >= Math.abs(vx)) {
      return vy < 0 ? "player-walk-up" : "player-walk-down";
    }
    return vx < 0 ? "player-walk-left" : "player-walk-right";
  }

  private getIdleAnimForDirection(vx: number, vy: number): string {
    if (Math.abs(vy) >= Math.abs(vx)) {
      return vy < 0 ? "player-idle-up" : "player-idle-down";
    }
    return vx < 0 ? "player-idle-left" : "player-idle-right";
  }

  private spawnProjectileAtAngle(angle: number): void {
    const spawnOffset = 20;
    const spawnX = this.player.x + Math.cos(angle) * spawnOffset;
    const spawnY = this.player.y + Math.sin(angle) * spawnOffset;
    const vx = Math.cos(angle) * PROJECTILE_SPEED;
    const vy = Math.sin(angle) * PROJECTILE_SPEED;
    const projectileTextureKey = GameState.get().getProjectileTextureKey();
    const projectile = this.physics.add.image(
      spawnX,
      spawnY,
      projectileTextureKey
    );
    projectile.body.setAllowGravity(false);
    this.projectiles.add(projectile);
    projectile.body.setVelocity(vx, vy);
  }

  private shoot() {
    getAudioManager(this)?.playSfx("shoot");
    if (this.anims.exists("player-attack")) {
      this.player.anims.play("player-attack", false);
    }

    const settings = getSettings();
    let targetX: number;
    let targetY: number;

    if (settings.aimMode === "straight") {
      const { vx, vy } = this.lastFacingDirection;
      const len = Math.sqrt(vx * vx + vy * vy) || 1;
      targetX = this.player.x + (vx / len) * 100;
      targetY = this.player.y + (vy / len) * 100;
    } else {
      const pointer = this.input.activePointer;
      pointer.updateWorldPoint(this.cameras.main);
      const pointerValid =
        Number.isFinite(pointer.worldX) && Number.isFinite(pointer.worldY);
      if (pointerValid) {
        targetX = pointer.worldX;
        targetY = pointer.worldY;
      } else {
        const { vx, vy } = this.lastFacingDirection;
        const len = Math.sqrt(vx * vx + vy * vy) || 1;
        targetX = this.player.x + (vx / len) * 100;
        targetY = this.player.y + (vy / len) * 100;
      }
    }

    const baseAngle = Phaser.Math.Angle.Between(
      this.player.x,
      this.player.y,
      targetX,
      targetY
    );

    const gameState = GameState.get();
    const { triple_shot: tripleChance, omnidirectional_burst: omniChance } =
      getShootChances(gameState);

    // Triple Shot: chance to fire 3 projectiles (aimed, -15°, +15°)
    if (tripleChance > 0 && Math.random() < tripleChance) {
      const deg15 = Phaser.Math.DegToRad(15);
      this.spawnProjectileAtAngle(baseAngle);
      this.spawnProjectileAtAngle(baseAngle - deg15);
      this.spawnProjectileAtAngle(baseAngle + deg15);
    } else {
      this.spawnProjectileAtAngle(baseAngle);
    }

    // Omnidirectional Burst: chance to add 8 projectiles in a circle
    if (omniChance > 0 && Math.random() < omniChance) {
      for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * Math.PI * 2;
        this.spawnProjectileAtAngle(angle);
      }
    }
  }

  private spawnEnemy() {
    let x: number;
    let y: number;

    const spawnLayer = this.map.getObjectLayer("SpawnPoints");
    if (spawnLayer && spawnLayer.objects.length > 0) {
      const point = Phaser.Utils.Array.GetRandom(spawnLayer.objects);
      x = point.x ?? 0;
      y = point.y ?? 0;
    } else {
      const bounds = this.physics.world.bounds;
      const side = Phaser.Math.Between(0, 3);
      if (side === 0) {
        x = bounds.left;
        y = Phaser.Math.Between(bounds.top, bounds.bottom);
      } else if (side === 1) {
        x = bounds.right;
        y = Phaser.Math.Between(bounds.top, bounds.bottom);
      } else if (side === 2) {
        x = Phaser.Math.Between(bounds.left, bounds.right);
        y = bounds.top;
      } else {
        x = Phaser.Math.Between(bounds.left, bounds.right);
        y = bounds.bottom;
      }
    }

    const round = GameState.get().getRound();
    const profile = pickWeightedMonster();
    const hp = getEnemyHpForRound(round, profile);
    const enemy = this.add.enemy(x, y, profile, hp);
    this.enemies.add(enemy);
  }

  private startEnemySpawn() {
    this.time.addEvent({
      delay: ENEMY_SPAWN_INTERVAL_MS,
      callback: () => {
        if (this.roundOverlayVisible) return;
        const round = GameState.get().getRound();
        const count = getSpawnCountForRound(round);
        for (let i = 0; i < count; i++) {
          this.spawnEnemy();
        }
      },
      loop: true,
    });
  }

  private async handleGameOver() {
    if (this.gameOverTriggered) return;
    this.gameOverTriggered = true;

    getAudioManager(this)?.stopMusic();

    const gameState = GameState.get();
    const sessionId = gameState.getSessionId();
    let rank: number | null = null;

    if (sessionId !== null) {
      try {
        const payload = gameState.toApiPayload();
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

    EventBus.emit("game-over", gameState.getScore(), rank);
    this.scene.start("GameOverScene", { score: gameState.getScore(), rank });
  }

  private playerHitByEnemy(
    enemyObj:
      | Phaser.Types.Physics.Arcade.GameObjectWithBody
      | Phaser.Physics.Arcade.Body
      | Phaser.Physics.Arcade.StaticBody
      | Phaser.Tilemaps.Tile
  ): void {
    if (this.gameOverTriggered) return;
    const now = Date.now();
    if (now < this.invincibleUntil) return;

    const enemy = "gameObject" in enemyObj ? enemyObj.gameObject : enemyObj;
    const damage = enemy instanceof Enemy ? enemy.getDamage() : 1;

    this.invincibleUntil = now + PLAYER_INVINCIBILITY_MS;
    GameState.get().takeDamage(damage);

    if (GameState.get().getHealth() <= 0) {
      GameState.get().incrementStat("deaths", 1);
      void this.handleGameOver();
    }
  }

  private hitEnemy(
    projectile:
      | Phaser.Types.Physics.Arcade.GameObjectWithBody
      | Phaser.Physics.Arcade.Body
      | Phaser.Physics.Arcade.StaticBody
      | Phaser.Tilemaps.Tile,
    enemy:
      | Phaser.Types.Physics.Arcade.GameObjectWithBody
      | Phaser.Physics.Arcade.Body
      | Phaser.Physics.Arcade.StaticBody
      | Phaser.Tilemaps.Tile
  ) {
    const proj =
      "gameObject" in projectile ? projectile.gameObject : projectile;
    const e = "gameObject" in enemy ? enemy.gameObject : enemy;
    proj.destroy();

    const enemyObj = "gameObject" in e ? e.gameObject : e;
    if (!(enemyObj instanceof Enemy)) return;

    const projectileDamage = GameState.get().getProjectileDamage();
    enemyObj.takeDamage(projectileDamage);
    getAudioManager(this)?.playSfx("hit");

    if (enemyObj.isDead()) {
      getAudioManager(this)?.playSfx("enemyDeath");
      enemyObj.destroy();
      GameState.get().addScore(enemyObj.getPoints());
      GameState.get().incrementStat("kills", 1);
      GameState.get().incrementRoundKill();

      if (GameState.get().canAdvanceRound() && !this.roundOverlayVisible) {
        this.roundOverlayVisible = true;
        GameState.get().addTalentPoint();
        this.player.setVelocity(0, 0);
        this.physics.pause();
        EventBus.emit("round-complete");
      }
    }
  }

  private onPauseResume = (): void => {
    this.paused = false;
    this.physics.resume();
  };

  private onPauseQuit = (): void => {
    void this.handleGameOver();
  };

  private onRoundContinue = (): void => {
    const gameState = GameState.get();
    const sessionId = gameState.getSessionId();
    if (sessionId !== null) {
      // Fire-and-forget: round telemetry must never stall the game.
      ApiService.submitRound({
        sessionId,
        roundNumber: gameState.getRound(),
        kills: gameState.getRoundKills(),
        durationMs: gameState.getRoundDurationMs(),
        scoreAtEnd: gameState.getScore(),
      }).catch((error: unknown) => console.warn("Round submission failed", error));
    }
    gameState.advanceRound();

    // Reset invincibility so player can take damage in the new round
    this.invincibleUntil = 0;

    // Clear the field for the new round
    this.enemies.clear(true, true);
    this.projectiles.clear(true, true);

    // Return player to map center
    const mapWidthPx = this.map.widthInPixels;
    const mapHeightPx = this.map.heightInPixels;
    this.player.setPosition(mapWidthPx / 2, mapHeightPx / 2);

    this.roundOverlayVisible = false;
    this.physics.resume();
  };

  update() {
    if (this.roundOverlayVisible) return;

    // Pause menu on pause key
    if (Phaser.Input.Keyboard.JustDown(this.pauseKey)) {
      this.paused = true;
      this.physics.pause();
      EventBus.emit("pause-requested");
      return;
    }

    if (this.paused) return;

    // Invincibility flash (use Date.now() so timing isn't affected by physics pause / tab focus)
    const now = Date.now();
    if (now < this.invincibleUntil) {
      this.player.setAlpha(Math.sin(now * 0.015) > 0 ? 1 : 0.4);
    } else {
      this.player.setAlpha(1);
    }

    // Movement (from keybindings)
    let vx = 0;
    let vy = 0;
    if (this.moveKeys.left.isDown) vx -= 1;
    if (this.moveKeys.right.isDown) vx += 1;
    if (this.moveKeys.up.isDown) vy -= 1;
    if (this.moveKeys.down.isDown) vy += 1;

    if (vx !== 0 || vy !== 0) {
      const len = Math.sqrt(vx * vx + vy * vy) || 1;
      const speedMult = getPlayerSpeedMultiplier(GameState.get());
      const speed = this.heroProfile.stats.speed * speedMult;
      this.player.setVelocity(
        (vx / len) * speed,
        (vy / len) * speed
      );
      this.lastFacingDirection = { vx, vy };
      this.player.setFlipX(false);
      const targetAnim = this.getWalkAnimForDirection(vx, vy);
      if (this.anims.exists(targetAnim) && this.player.anims.currentAnim?.key !== targetAnim) {
        this.player.anims.play(targetAnim, true);
      }
    } else {
      this.player.setVelocity(0, 0);
      this.player.setFlipX(false);
      const targetAnim = this.getIdleAnimForDirection(
        this.lastFacingDirection.vx,
        this.lastFacingDirection.vy
      );
      if (this.anims.exists(targetAnim) && this.player.anims.currentAnim?.key !== targetAnim) {
        this.player.anims.play(targetAnim, true);
      }
    }

    if (Phaser.Input.Keyboard.JustDown(this.shootKey)) {
      this.shoot();
    }

    // Enemy movement is handled by Monster.preUpdate

    // Remove projectiles that go off-screen
    const bounds = this.physics.world.bounds;
    this.projectiles.getChildren().forEach((child) => {
      if (!(child instanceof Phaser.Physics.Arcade.Image)) return;
      const proj = child;
      if (
        proj.x < bounds.left - 20 ||
        proj.x > bounds.right + 20 ||
        proj.y < bounds.top - 20 ||
        proj.y > bounds.bottom + 20
      ) {
        proj.destroy();
      }
    });
  }
}
