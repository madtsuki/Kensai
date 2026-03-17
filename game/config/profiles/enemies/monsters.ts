import type { EnemyProfile } from "../types";

/**
 * Monster profiles. Assets under Actor/Monsters/{Name}/
 * Most use SpriteSheet.png; some (e.g. Slime) use {Name}.png.
 */
export const MONSTER_PROFILES: Record<string, EnemyProfile> = {
  skull_blue: {
    id: "skull_blue",
    displayName: "Blue Skull",
    textureKey: "enemy-skull-blue",
    assetPath: "Actor/Monsters/SkullBlue",
    frameConfig: { width: 16, height: 16 },
    stats: { baseHp: 1, speed: 80, damage: 1, points: 10 },
    behavior: "chase",
    spawnWeight: 10,
  },
  slime: {
    id: "slime",
    displayName: "Slime",
    textureKey: "enemy-slime",
    assetPath: "Actor/Monsters/Slime",
    assetFileName: "Slime.png",
    frameConfig: { width: 16, height: 16 },
    stats: { baseHp: 1, speed: 60, damage: 1, points: 8 },
    behavior: "chase",
    spawnWeight: 8,
  },
  spider_yellow: {
    id: "spider_yellow",
    displayName: "Yellow Spider",
    textureKey: "enemy-spider-yellow",
    assetPath: "Actor/Monsters/SpiderYellow",
    frameConfig: { width: 16, height: 16 },
    stats: { baseHp: 2, speed: 100, damage: 1, points: 15 },
    behavior: "flee",
    spawnWeight: 5,
  },
  bear: {
    id: "bear",
    displayName: "Bear",
    textureKey: "enemy-bear",
    assetPath: "Actor/Monsters/Bear",
    frameConfig: { width: 16, height: 16 },
    stats: { baseHp: 2, speed: 70, damage: 2, points: 20 },
    behavior: "chase",
    spawnWeight: 3,
  },
  blue_bat: {
    id: "blue_bat",
    displayName: "Blue Bat",
    textureKey: "enemy-blue-bat",
    assetPath: "Actor/Monsters/BlueBat",
    frameConfig: { width: 16, height: 16 },
    stats: { baseHp: 1, speed: 90, damage: 1, points: 12 },
    behavior: "patrol",
    spawnWeight: 6,
  },
};
