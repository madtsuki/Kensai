import type { MedalId } from "../shared/medals";

/** Art for each medal (24x24 skill icons from the Ninja Adventure pack), relative to /assets. */
export const MEDAL_ICONS: Readonly<Record<MedalId, string>> = {
  double_slash: "Ui/Skill Icon/Spell/Cut.png",
  triple_slash: "Ui/Skill Icon/Spell/AttackUpgrade.png",
  quad_slash: "Ui/Skill Icon/Spell/MagicWeapon.png",
  rampage_5: "Ui/Skill Icon/Spell/OrbFire.png",
  rampage_10: "Ui/Skill Icon/Spell/Fireball.png",
  rampage_20: "Ui/Skill Icon/Spell/Explosion.png",
  untouchable: "Ui/Skill Icon/Spell/DefenseUpgrade.png",
  flawless_boss: "Ui/Skill Icon/Spell/OrbLight.png",
  last_breath: "Ui/Skill Icon/Spell/Death.png",
  shadow_strike: "Ui/Skill Icon/Spell/Camouflage.png",
};

export function medalIconKey(id: MedalId): string {
  return `medal-icon-${id}`;
}
