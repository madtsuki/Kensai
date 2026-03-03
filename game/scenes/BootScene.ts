import Phaser from "phaser";
import { CharacterLoader } from "../CharacterLoader";
import {
  getCharacterConfig,
  PLAYER_CHARACTER_ID,
  CHARACTER_REGISTRY,
} from "../config/characters";

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: "BootScene" });
  }

  preload() {
    // Load player character (change PLAYER_CHARACTER_ID in config/characters.ts to switch)
    const characterConfig =
      getCharacterConfig(PLAYER_CHARACTER_ID) ?? CHARACTER_REGISTRY["Boy"];
    const characterLoader = new CharacterLoader(this, characterConfig);
    characterLoader.preload("player");

    // Projectile: red circle (6px) - keep procedural for visibility
    const projR = 3;
    const projGfx = this.add.graphics();
    projGfx.fillStyle(0xff0000, 1);
    projGfx.fillCircle(projR, projR, projR);
    projGfx.generateTexture("projectile", projR * 2, projR * 2);
    projGfx.destroy();

    // GiantSlime enemy: 310x52 sprite sheet, 5 frames of 62x52
    this.load.spritesheet("enemy", "/assets/game/giantslime.png", {
      frameWidth: 62,
      frameHeight: 52,
    });

    // Tilemap: test map (Phaser requires fixed-size maps, not infinite)
    this.load.tilemapTiledJSON("map", "/assets/maps/test.json");
    this.load.image("TilesetField", "/assets/tilesets/TilesetField.png");
  }

  create() {
    const characterConfig =
      getCharacterConfig(PLAYER_CHARACTER_ID) ?? CHARACTER_REGISTRY["Boy"];
    const characterLoader = new CharacterLoader(this, characterConfig);
    characterLoader.createAnimations("player");

    this.scene.start("MainScene");
  }
}
