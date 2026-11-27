import * as Phaser from "phaser";
import { CharacterLoader } from "../loaders/CharacterLoader";
import {
  getHeroProfile,
  PLAYER_CHARACTER_ID,
  HERO_PROFILES,
  DEFAULT_HERO_PROFILE,
} from "../content/heroes";
import { createEnemyAnimations, preloadEnemy } from "../loaders/EnemyLoader";
import { createFxAnimations, preloadFx } from "../loaders/FxLoader";
import { createDungeonAnimations, preloadDungeon } from "../loaders/DungeonLoader";
import { PICKUP_TEXTURES } from "../entities/Pickup";
import { AUGMENT_ICON_IDS, AUGMENT_ICONS, augmentIconKey } from "../content/augments";
import { assetPath } from "../loaders/assetPath";
import { ALL_ENEMY_PROFILES } from "../content/enemies";
import { preloadAudio, AudioManager } from "../services/AudioManager";

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: "BootScene" });
  }

  preload() {
    // Load player character (change PLAYER_CHARACTER_ID in content/heroes.ts to switch)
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

    preloadFx(this);

    preloadDungeon(this);
    for (const texture of Object.values(PICKUP_TEXTURES)) {
      this.load.image(texture.key, assetPath(texture.path));
    }
    for (const icon of AUGMENT_ICON_IDS) {
      this.load.image(augmentIconKey(icon), assetPath(AUGMENT_ICONS[icon]));
    }

    // Audio
    preloadAudio(this);
  }

  create() {
    const heroProfile =
      getHeroProfile(PLAYER_CHARACTER_ID) ?? DEFAULT_HERO_PROFILE;
    const characterLoader = new CharacterLoader(this, heroProfile);
    characterLoader.createAnimations("player");
    for (const profile of Object.values(ALL_ENEMY_PROFILES)) {
      createEnemyAnimations(this, profile);
    }
    createFxAnimations(this);
    createDungeonAnimations(this);

    this.registry.set("audioManager", new AudioManager(this));

    this.scene.start("MenuScene");
  }
}
