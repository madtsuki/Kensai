import * as Phaser from "phaser";
import { CharacterLoader } from "../CharacterLoader";
import {
  getHeroProfile,
  PLAYER_CHARACTER_ID,
  HERO_PROFILES,
  DEFAULT_HERO_PROFILE,
} from "../config/profiles/heroes";
import { preloadEnemy } from "../loaders/EnemyLoader";
import { ALL_ENEMY_PROFILES } from "../config/profiles/enemies";
import { preloadAudio, AudioManager } from "../services/AudioManager";

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: "BootScene" });
  }

  preload() {
    // Load player character (change PLAYER_CHARACTER_ID in config/profiles/heroes.ts to switch)
    const heroProfile =
      getHeroProfile(PLAYER_CHARACTER_ID) ?? DEFAULT_HERO_PROFILE;
    const characterLoader = new CharacterLoader(this, heroProfile);
    characterLoader.preload("player");

    // Projectiles: load unique textures from hero profiles
    const projectileAssets = new Map<string, string>();
    for (const profile of Object.values(HERO_PROFILES)) {
      if (!projectileAssets.has(profile.projectileTextureKey)) {
        projectileAssets.set(
          profile.projectileTextureKey,
          profile.projectileAssetPath
        );
      }
    }
    for (const [key, path] of projectileAssets) {
      this.load.image(key, `/assets/${path}`);
    }

    // Enemies: load from profiles (case-sensitive paths)
    for (const profile of Object.values(ALL_ENEMY_PROFILES)) {
      preloadEnemy(this, profile);
    }

    // Tilemap: test map (Phaser requires fixed-size maps, not infinite)
    this.load.tilemapTiledJSON("map", "/assets/maps/test.json");
    this.load.image("TilesetField", "/assets/tilesets/TilesetField.png");

    // Audio
    preloadAudio(this);
  }

  create() {
    const heroProfile =
      getHeroProfile(PLAYER_CHARACTER_ID) ?? DEFAULT_HERO_PROFILE;
    const characterLoader = new CharacterLoader(this, heroProfile);
    characterLoader.createAnimations("player");

    this.registry.set("audioManager", new AudioManager(this));

    this.scene.start("MenuScene");
  }
}
