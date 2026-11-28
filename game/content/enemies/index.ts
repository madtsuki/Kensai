export { MONSTER_PROFILES } from "./monsters";

import { MONSTER_PROFILES } from "./monsters";
import type { EnemyProfile } from "../types";

export const ALL_ENEMY_PROFILES: Record<string, EnemyProfile> = {
  ...MONSTER_PROFILES,
};
