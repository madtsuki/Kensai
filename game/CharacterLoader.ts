import * as Phaser from "phaser";
import { NINJA_ADVENTURE_FRAME_LAYOUT } from "./config/CharacterConfig";
import { assetPath } from "./config/profiles/assetPath";
/**
 * Config shape for CharacterLoader (HeroProfile or legacy CharacterConfig).
 */
interface CharacterLoaderConfig {
  readonly assetPath: string;
}

/**
 * Loads and registers character animations from the Ninja Adventure pack.
 * Use in BootScene to load any character by config.
 * Assets are expected at: public/assets/Actor/Characters/{Name}/SeparateAnim/
 */
export class CharacterLoader {
  constructor(
    private scene: Phaser.Scene,
    private config: CharacterLoaderConfig
  ) {}

  /**
   * Call from scene preload(). Loads Idle, Walk, and Attack spritesheets.
   * Textures are registered with outputPrefix so MainScene can use "player-idle", etc.
   */
  preload(outputPrefix: string = "player"): void {
    const base = assetPath(`${this.config.assetPath}/SeparateAnim`);
    this.scene.load.spritesheet(`${outputPrefix}-idle`, `${base}/Idle.png`, {
      frameWidth: 16,
      frameHeight: 16,
    });
    this.scene.load.spritesheet(`${outputPrefix}-walk`, `${base}/Walk.png`, {
      frameWidth: 16,
      frameHeight: 16,
    });
    this.scene.load.spritesheet(`${outputPrefix}-attack`, `${base}/Attack.png`, {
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
