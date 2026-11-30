/**
 * Capstone abilities: the last node of every talent path. A learned ability goes
 * on the secondary button with its own cooldown. Data only; DungeonScene runs them
 * (`performAbility`).
 */
export const ABILITY_IDS = ["shadow_clone", "fan_of_blades", "whirlwind", "ground_slam"] as const;
export type AbilityId = (typeof ABILITY_IDS)[number];

export interface AbilityDefinition {
  readonly id: AbilityId;
  readonly name: string;
  readonly description: string;
  /** 24x24 skill icon from the Ninja Adventure pack, relative to /assets. */
  readonly icon: string;
  /** Short label for the touch button. */
  readonly buttonLabel: string;
  readonly cooldownMs: number;
}

/** Tuning for each ability, read by DungeonScene. */
export const ABILITY_TUNING = {
  shadowClone: { durationMs: 6000 },
  fanOfBlades: { projectiles: 16 },
  whirlwind: { durationMs: 2000, tickMs: 250, radius: 52, damageMultiplier: 0.6, moveSpeedPenalty: -0.5 },
  groundSlam: { leapMs: 180, leapSpeed: 520, radius: 72, damageMultiplier: 2 },
} as const;

export const ABILITIES: Readonly<Record<AbilityId, AbilityDefinition>> = {
  shadow_clone: {
    id: "shadow_clone",
    name: "Shadow Clone",
    description: "A shadow clone appears for 6s and copies every throw you make.",
    icon: "Ui/Skill Icon/Spell/Necromancy.png",
    buttonLabel: "CLONE",
    cooldownMs: 14000,
  },
  fan_of_blades: {
    id: "fan_of_blades",
    name: "Fan of Blades",
    description: "Throw 16 shurikens in a ring around you. Each one carries your on-hit effects.",
    icon: "Ui/Skill Icon/Spell/Explosion.png",
    buttonLabel: "FAN",
    cooldownMs: 8000,
  },
  whirlwind: {
    id: "whirlwind",
    name: "Whirlwind",
    description: "Spin for 2s, hitting everything around you 4 times a second. You move at half speed while spinning.",
    icon: "Ui/Skill Icon/Spell/BookWind.png",
    buttonLabel: "SPIN",
    cooldownMs: 10000,
  },
  ground_slam: {
    id: "ground_slam",
    name: "Ground Slam",
    description: "Leap toward your aim and slam the ground: heavy damage around you, and enemies are stunned for 1.5s.",
    icon: "Ui/Skill Icon/Spell/RockSpike.png",
    buttonLabel: "SLAM",
    cooldownMs: 12000,
  },
};

export function getAbility(id: AbilityId): AbilityDefinition {
  return ABILITIES[id];
}
