# Talent trees v2: two paths, capstone abilities

Status: built in one PR (#115), on top of PR #114 (two heroes with one attack each). "Built" below lists where the build differs from this design. Open questions at the end list the defaults taken.

## Why

Augments, talents and items all handed out the same stats, so no choice felt different. The new split:

| System | Job |
|---|---|
| **Talent tree** | Changes how your hero plays: effects (bleed, chain lightning, explode on kill) and one active ability. Takes over the augments' job. |
| **Items** | The numbers: plain stats, plus rare effects on uniques and Mythics. |
| **Augments** | Removed once the trees ship (paused today with `AUGMENTS_ENABLED`). |

## Goals

1. **You can't take everything.** A run earns fewer points than the tree holds, so every run is a build.
2. **Two paths per hero, like WoW specs.** Each path goes 5 tiers deep and ends in a **capstone ability**.
3. **Abilities on the secondary button.** The button freed up in PR #114 becomes the capstone ability. Before you reach it, the button does nothing and its touch button is hidden.
4. **No interruptions.** Points are spent when the player chooses, never in a pop-up during a fight.
5. **Real choices in the middle.** Either/or nodes hold the old augment effects: pick one of two, for the rest of the run.

## The rules

### Spec before the run, points during it

- **Hero select:** pick a hero, then a **spec** (one of its two paths). The spec card shows the path's capstone ability, so you know what you're working toward. MetaState remembers the last spec per hero.
- **During the run:** every level-up gives 1 talent point. Spend points any time with T (pauses the game, as today), or on the floor-complete screen, which already shows the tree. The HUD shows a badge while points are unspent. No pop-ups.
- Points can't be refunded during a run. Each run starts from an empty tree.

### Paths and gates

- **Your spec's path:** all 5 tiers are open. A tier opens once you've spent enough points in that path (WoW style):

  | Tier | Needs in this path |
  |---|---|
  | 1 | 0 |
  | 2 | 3 |
  | 3 | 6 |
  | 4 | 8 |
  | 5 (capstone) | 12 |

- **The other path:** only tiers 1 and 2. You can dip into it but never take its capstone or its deep nodes.
- **Point cap: 20 per run** (levels 2–21). A full path costs 16, so a finished build is the whole spec plus 4 points of dip. Endless runs reach the cap and stop earning points. After that, items and Mythics carry the endless climb.

### Node kinds

| Kind | What it does | Ranks |
|---|---|---|
| **Stat** | A stat modifier, like today's talents. Small fillers. | 2–3 |
| **Effect** | A gameplay hook (on hit, on kill, on dodge, on damaged, on room enter or clear), like today's augments. Ranks scale the effect. | 1–2 |
| **Choice** | Two effects; pick one for the rest of the run. Shows as a split slot. | 1 |
| **Ability** | The capstone: an active ability on the secondary button, with a cooldown. | 1 |

## Shadow Ninja (ranged)

### Shadow path: one target at a time, crits and bleeds

| Tier | Node | Kind | Per rank |
|---|---|---|---|
| 1 | Keen Edge | stat | crit chance +4 / 8 / 12% |
| 1 | Fleet | stat | move speed +8 / 16 / 25% |
| 2 | Serrated Stars | effect | throws bleed (1 / 2 stacks) |
| 2 | Evasion | stat | dodge cooldown −15 / −30% |
| 3 | **Reflex** or **Phantom Trail** | choice | dodge resets your throw, *or* dodging poisons enemies around you |
| 4 | Lethal | stat | crit damage +0.5× / +1× |
| 4 | Opportunist | effect | +25 / 50% damage to enemies with a status effect |
| 5 | **Shadow Clone** | ability | a clone appears for 6s and copies your throws. Cooldown 14s |

### Storm path: many projectiles, area damage

| Tier | Node | Kind | Per rank |
|---|---|---|---|
| 1 | Quick Draw | stat | throw cooldown −8 / 16 / 24% |
| 1 | Hardy | stat | max health +1 / 2 / 3 |
| 2 | Split Shot | stat | triple-shot chance +15 / 35% |
| 2 | Heavy Stars | stat | ranged damage +15 / 30% |
| 3 | **Chain Lightning** or **Volatile** | choice | crits arc to nearby enemies, *or* enemies explode on death |
| 4 | Omni Burst | stat | chance to throw in every direction +10 / 22% |
| 4 | Static | effect | hits slow enemies; rank 2 also deals +20% damage to slowed enemies |
| 5 | **Fan of Blades** | ability | throw 16 shurikens in a ring, each with your on-hit effects. Cooldown 8s |

## Hero, the brawler (melee)

### Fury path: speed and sustain

| Tier | Node | Kind | Per rank |
|---|---|---|---|
| 1 | Heavy Hands | stat | melee damage +10 / 20 / 30% |
| 1 | Footwork | stat | move speed +8 / 16 / 25% |
| 2 | Flurry | stat | attack speed +15 / 30% |
| 2 | Bleeding Edge | effect | melee hits bleed (1 / 2 stacks) |
| 3 | **Bloodlust** or **Ember Fists** | choice | 10% chance to heal 1 on kill, *or* 25% chance to burn on hit |
| 4 | Crushing Blow | stat | crit damage +0.5× / +1× |
| 4 | Fighting Spirit | stat | crit chance +6 / 12% |
| 5 | **Whirlwind** | ability | spin for 2s, hitting everything around you every 0.25s at half move speed. Cooldown 10s |

### Iron path: toughness and punishment

| Tier | Node | Kind | Per rank |
|---|---|---|---|
| 1 | Iron Body | stat | max health +1 / 2 / 3 |
| 1 | Stone Skin | stat | damage taken −5 / 10 / 15% |
| 2 | Thorns | effect | getting hit damages enemies around you (2 / 4) |
| 2 | Rolling Guard | stat | dodge cooldown −15 / −30% |
| 3 | **Aegis** or **Second Wind** | choice | a 1-point shield on entering a room, *or* heal 1 when you clear a room |
| 4 | Unbreakable | stat | max health +1 / +2 |
| 4 | Shockwave | effect | the third hit of the combo also hits everything around you (50 / 100% damage) |
| 5 | **Ground Slam** | ability | leap to the aim point and slam: damage and a 1.5s stun in a radius. Cooldown 12s |

Every path holds 16 points: tier 1 = 6 (two 3-rank nodes), tier 2 = 4 (two 2-rank nodes), tier 3 = 1, tier 4 = 4 (two 2-rank nodes), tier 5 = 1. The values are starting points for the balance model.

## Where the augments go

| Augment | Goes to |
|---|---|
| Bleeding Edge, Venom, Ember, Frostbite, Chain Lightning, Volatile, Phantom Trail, Reflex, Thorns, Aegis, Second Wind, Vampiric | Effect and choice nodes above (renamed where it reads better) |
| Triple Shot, Omni Burst, plain stat augments | Stat nodes above, or item lines |
| Glass Cannon, Executioner | Unique or Mythic item effects (rule-breakers belong to items) |
| Greed, Magnet | Relic lines (economy belongs to items) |

Delete the augment content, `DraftOverlay`, `builds/draft.ts`, the augment unlocks and `/admin/augments` in the last PR. Players who bought augment unlocks get their souls back (a one-time refund in `GET /api/profile`, logged).

## Engine changes

- **`content/talents.ts`:** `TalentNode` becomes a discriminated union on `kind` (`stat` | `effect` | `choice` | `ability`) with `path` and `tier: 1 | 2 | 3 | 4 | 5`. `TalentTree` holds two `TalentPath`s (`id`, `name`, `ability`). The exhaustive `switch` covers every node kind.
- **Rules in one Phaser-free place** (`content/talents.ts` or `builds/talentRules.ts`): `canSpend(tree, spec, ranks, choices, points)` covers the gates, the other-path limit, the cap and choice nodes. The game, the server and the heroes page all use it.
- **Effects reuse the augment machinery.** Effect and choice nodes declare `hooks(effects, rank)` like augments. `AugmentRuntime` becomes `TalentRuntime` (same subscribe and dispose), and `AugmentEffects` is renamed `GameplayEffects`.
- **Abilities** (`content/abilities.ts`, new): id, name, icon, cooldown and an `activate(effects, context)` that runs in the scene. New effects needed: `spawnClone`, `ringVolley`, `spin`, `leapSlam`, and a `stun` status in `combat/StatusEffects.ts`. `Player` gets an ability cooldown, and the `secondary` input fires it.
- **HUD and touch:** an ability slot with its icon and cooldown sweep where the throw cooldown is today. The touch button comes back, labeled with the ability, once it's learned.

## Server and anti-cheat

- `POST /api/runs` takes `spec`. Store it in a new `runs.spec` column. A spec has to belong to the hero.
- The run log records each spend: node id, rank or choice, and the level it was taken at. `validateRun` replays them through `canSpend` and checks that points never exceed `level − 1` or the cap. A bad tree rejects the run.
- Suspicion: capstone use rate and ability damage share join the existing signals.

## Balance

- The balance model swaps the augment budget for the tree: the best case per spec (full path plus the best 4-point dip), with abilities counted as damage per second over their cooldown.
- `ENDLESS_TARGETS` must pass for every hero × spec × tier. The capstone should arrive around the floor 3 boss on tier 1 (tune `xpForNextLevel` if levels come too slow or too fast).

## Website ↔ game parity

- **Hero select (game) and `/kensai/heroes` (website):** both paths side by side, the capstone ability, and the tier gates.
- **Tree overlay (in run) and the heroes page:** the same two-column grid, 5 rows, split slots for choice nodes.
- Update `docs/PARITY.md` in the same PRs.

## Built

Everything above shipped in one PR instead of four. Where the build differs:

- **Rules live in `content/talentRules.ts`** (`canSpend`, `applySpend`, `tierLock`, `replaySpends`, `resolveSpec`), next to `content/talents.ts`. Paths have no prerequisite arrows any more: tier gates replace them.
- **Abilities are data** (`content/abilities.ts`, tuning in `ABILITY_TUNING`); `DungeonScene.performAbility` runs them. Shadow Clone stands where it was cast and copies every throw (Triple Shot and Omni Burst included). Ground Slam is a short dash with i-frames, then the slam. Bosses are slowed to a stop by the stun but keep attacking; monsters stop entirely.
- **Two new effect hooks:** `onMeleeSwing` (Shockwave) and `GameplayEffects.damageTarget` / `targetHasStatus` (Opportunist, Static).
- **Items changed too.** Every weapon added melee damage only, so the throw-only Shadow Ninja got nothing from them. New ranged weapons: Bow, Longbow and Spirit Wand (`rangedDamage` lines). Without the augment budget a full-defense build died in one or two hits on deep endless floors, so one armor base per slot (Iron Helm, Lamellar, Greaves) now carries a `maxHealth` line that grows with item level.
- **Endless retune** (`balance-tuning` skill): endless floors keep 35% of the campaign's linear HP growth (`endless.hpPerFloorShare`) and enemy damage grows by 0.3 × √depth (was 0.45). Every hero × spec × tier passes `ENDLESS_TARGETS`; floor 30 kill time is 2.8× to 5× floor 3. The campaign is unchanged.
- **The balance model leaves abilities and effect talents out** (only stat talents, plus Triple Shot and Omni Burst projectiles). It is still a best case for plain damage; abilities are extra.
- **Not done yet:** Glass Cannon and Executioner as unique item effects, Greed and Magnet as relic lines, and the suspicion signals for ability use. Follow-ups.

## Open questions (defaults taken)

| Question | Default |
|---|---|
| Point cap | 20 (levels 2–21). Lower it if endless runs feel solved. |
| Change spec mid-run? | No. The spec is set when the run starts. |
| Daily runs | You pick the spec; the daily board stays one board for every spec. |
| Do capstones get upgrade nodes? | Not in v1. A later "tier 6" could add one either/or upgrade per ability. |
| Cavegirl and Monk | Stay hidden. They get two-path trees when they come back. |
| Do items add talent ranks ("+1 to Serrated Stars")? | Not in v1. A good later hook for Mythics. |
