import Phaser from "phaser";
import { CharacterLoader } from "../CharacterLoader";
import {
  getHeroProfile,
  PLAYER_CHARACTER_ID,
  HERO_PROFILES,
} from "../config/profiles/heroes";
import { preloadEnemy } from "../loaders/EnemyLoader";
import { ALL_ENEMY_PROFILES } from "../config/profiles/enemies";

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: "BootScene" });
  }

  preload() {
    // Load player character (change PLAYER_CHARACTER_ID in config/profiles/heroes.ts to switch)
    const heroProfile =
      getHeroProfile(PLAYER_CHARACTER_ID) ?? HERO_PROFILES["Boy"];
    const characterLoader = new CharacterLoader(this, heroProfile);
    characterLoader.preload("player");

    // Projectile: shuriken
    this.load.image("projectile", "/assets/items/fx/projectile/Shuriken.png");

    // Enemies: load from profiles (case-sensitive paths)
    for (const profile of Object.values(ALL_ENEMY_PROFILES)) {
      preloadEnemy(this, profile);
    }

    // Tilemap: test map (Phaser requires fixed-size maps, not infinite)
    this.load.tilemapTiledJSON("map", "/assets/maps/test.json");
    this.load.image("TilesetField", "/assets/tilesets/TilesetField.png");
  }

  create() {
    const heroProfile =
      getHeroProfile(PLAYER_CHARACTER_ID) ?? HERO_PROFILES["Boy"];
    const characterLoader = new CharacterLoader(this, heroProfile);
    characterLoader.createAnimations("player");

    this.scene.start("MenuScene");
  }
}
