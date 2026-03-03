import Phaser from "phaser";
import type { CharacterConfig } from "./config/CharacterConfig";
import { NINJA_ADVENTURE_FRAME_LAYOUT } from "./config/CharacterConfig";

const ASSETS_BASE = "/assets/game";

/**
 * Loads and registers character animations from the Ninja Adventure pack.
 * Use in BootScene to load any character by config.
 */
export class CharacterLoader {
  constructor(
    private scene: Phaser.Scene,
    private config: CharacterConfig
  ) {}

  /**
   * Call from scene preload(). Loads Idle, Walk, and Attack spritesheets.
   * Textures are registered with outputPrefix so MainScene can use "player-idle", etc.
   */
  preload(outputPrefix: string = "player"): void {
    const prefix = this.config.assetPrefix;
    this.scene.load.spritesheet(`${outputPrefix}-idle`, `${ASSETS_BASE}/${prefix}-idle.png`, {
      frameWidth: 16,
      frameHeight: 16,
    });
    this.scene.load.spritesheet(`${outputPrefix}-walk`, `${ASSETS_BASE}/${prefix}-walk.png`, {
      frameWidth: 16,
      frameHeight: 16,
    });
    this.scene.load.spritesheet(`${outputPrefix}-attack`, `${ASSETS_BASE}/${prefix}-attack.png`, {
      frameWidth: 16,
      frameHeight: 16,
    });
  }

  /**
   * Call from scene create(). Registers all animations with the given output prefix.
   * @param outputPrefix - Animation key prefix (e.g. "player" -> player-idle-down, player-walk-down)
   */
  createAnimations(outputPrefix: string = "player"): void {
    const { idle, walk, attack } = NINJA_ADVENTURE_FRAME_LAYOUT;

    // Idle: 4 static directional poses
    for (const [dir, frame] of Object.entries(idle)) {
      this.scene.anims.create({
        key: `${outputPrefix}-idle-${dir}`,
        frames: this.scene.anims.generateFrameNumbers(`${outputPrefix}-idle`, {
          start: frame,
          end: frame,
        }),
        frameRate: 1,
        repeat: 0,
      });
    }

    // Walk: 4 directional cycles (column layout)
    for (const [dir, frames] of Object.entries(walk)) {
      this.scene.anims.create({
        key: `${outputPrefix}-walk-${dir}`,
        frames: this.scene.anims.generateFrameNumbers(`${outputPrefix}-walk`, { frames: [...frames] }),
        frameRate: 10,
        repeat: -1,
      });
    }

    // Attack: 4 frames, play once
    this.scene.anims.create({
      key: `${outputPrefix}-attack`,
      frames: this.scene.anims.generateFrameNumbers(`${outputPrefix}-attack`, {
        start: attack.start,
        end: attack.end,
      }),
      frameRate: 12,
      repeat: 0,
    });
  }

  /**
   * Texture key for the idle spritesheet (used when creating the player sprite).
   */
  getIdleTextureKey(outputPrefix: string = "player"): string {
    return `${outputPrefix}-idle`;
  }
}
