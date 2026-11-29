import * as Phaser from "phaser";
import { CharacterLoader } from "../loaders/CharacterLoader";
import {
  getHeroProfile,
  heroAnimationPrefix,
  heroFacesetKey,
  V1_HERO_IDS,
  HERO_PROFILES,
  DEFAULT_HERO_PROFILE,
} from "../content/heroes";
import { createEnemyAnimations, preloadEnemy } from "../loaders/EnemyLoader";
import { createFxAnimations, preloadFx } from "../loaders/FxLoader";
import { createDungeonAnimations, preloadDungeon } from "../loaders/DungeonLoader";
import { UNLOCKS } from "../shared/meta";
import { PICKUP_TEXTURES } from "../entities/Pickup";
import { AUGMENT_ICON_IDS, AUGMENT_ICONS, augmentIconKey } from "../content/augments";
import { MEDAL_ICONS, medalIconKey } from "../content/medalIcons";
import { MEDAL_IDS } from "../shared/medals";
import { talentIconKey, talentIconPaths } from "../content/talents";
import { ITEM_BASES, itemIconKey } from "../shared/loot/catalog";
import { assetPath } from "../loaders/assetPath";
import { ALL_ENEMY_PROFILES } from "../content/enemies";
import { preloadAudio, AudioManager } from "../services/AudioManager";

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: "BootScene" });
  }

  preload() {
    // Playable heroes: one animation set per v1 hero, plus facesets for hero select.
    for (const heroId of V1_HERO_IDS) {
      const hero = getHeroProfile(heroId) ?? DEFAULT_HERO_PROFILE;
      new CharacterLoader(this, hero).preload(heroAnimationPrefix(heroId));
      this.load.image(heroFacesetKey(heroId), assetPath(`${hero.assetPath}/Faceset.png`));
    }
    // Cosmetic skins: other pack characters, drawn with the same animation layout.
    for (const unlock of UNLOCKS) {
      if (unlock.kind !== "skin" || unlock.characterId === undefined) continue;
      const character = getHeroProfile(unlock.characterId);
      if (character !== undefined) new CharacterLoader(this, character).preload(heroAnimationPrefix(character.id));
    }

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
    for (const medal of MEDAL_IDS) {
      this.load.image(medalIconKey(medal), assetPath(MEDAL_ICONS[medal]));
    }
    for (const path of talentIconPaths()) {
      this.load.image(talentIconKey(path), assetPath(path));
    }
    for (const base of ITEM_BASES) {
      this.load.image(itemIconKey(base.id), assetPath(base.icon));
    }

    // Audio
    preloadAudio(this);
  }

  create() {
    for (const heroId of V1_HERO_IDS) {
      const hero = getHeroProfile(heroId) ?? DEFAULT_HERO_PROFILE;
      new CharacterLoader(this, hero).createAnimations(heroAnimationPrefix(heroId));
    }
    for (const unlock of UNLOCKS) {
      if (unlock.kind !== "skin" || unlock.characterId === undefined) continue;
      const character = getHeroProfile(unlock.characterId);
      if (character !== undefined) new CharacterLoader(this, character).createAnimations(heroAnimationPrefix(character.id));
    }
    for (const profile of Object.values(ALL_ENEMY_PROFILES)) {
      createEnemyAnimations(this, profile);
    }
    createFxAnimations(this);
    createDungeonAnimations(this);

    this.registry.set("audioManager", new AudioManager(this));

    this.scene.start("MenuScene");
  }
}
