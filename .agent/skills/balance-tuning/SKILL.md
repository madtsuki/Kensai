---
name: balance-tuning
description: Retune Kensai's difficulty curve (enemy and boss HP, contact damage, endless scaling, effect damage) and check it against what players can reach. Use when asked to rebalance, retune scaling, fix bullet sponges or one-shots, change BALANCE numbers in content/balance.ts, add augments, talents, gear or heroes that change player damage or health, or when the balance model test fails.
---

# Kensai balance tuning

Difficulty is a curve: enemy toughness per floor against what a player can reach by then. Never change one side without looking at the other. The balance model does that comparison and a test guards it.

## Files

| File | What it holds |
|------|---------------|
| `packages/game/content/balance.ts` | `BALANCE`: every knob. `enemies` and `bosses` (campaign growth), `endless` (floors past `CAMPAIGN_FLOORS`), `encounters` (room budget, wave size), `tiers` |
| `packages/game/config/scaling.ts` | Formulas reading those knobs: `enemyHpFloorMultiplier`, `bossHpFloorMultiplier`, `getEnemyHp`, `getBossHp`, `getEnemyDamage`, `tierDamage`, `effectDamageScale` |
| `packages/game/config/balanceModel.ts` | The model: best-case player damage, health and armor per floor, read from hero stats, the spec's talents and gear bases; `MODEL_ASSUMPTIONS`, `ENDLESS_TARGETS`, `floorBalance()`, `balanceTable()` |
| `packages/game/config/balanceModel.test.ts` | Guardrails for every v1 hero and tier, plus the curve snapshot |
| `packages/game/config/__snapshots__/balance-curve.md` | The curve as markdown tables (generated; review its diff) |

## How the curve works

- **Enemy HP** = base HP × `(1 + (floor - 1) × enemies.hpPerFloor)` × `(1 + endless.hpGrowth) ^ endlessDepth` × elite × tier. Bosses use `bosses.hpPerFloor`. The compounding term is the dangerous one: 0.12 gave 21× extra HP by floor 30.
- **Contact damage** = base + ⌊campaign steps × `enemies.damagePerFloor`⌋ (`getEnemyDamage`, stops growing after the campaign).
- **Every hit on the player** (contact, projectiles, boss patterns, explosions) goes through `tierDamage(amount, tier, floor)`: × the tier's `enemyDamage` × `endlessDamageMultiplier(floor)` = `1 + endless.damageGrowth × √endlessDepth`. The square root front-loads the ramp (builds are near full power by floor 6) and flattens it so floor 30 doesn't one-shot.
- **Attack tempo** = `1 + endlessDepth × endless.attackTempoGrowth`, capped at `endless.maxAttackTempo`. Monster cooldown and recovery, and boss rests and pattern recoveries, are divided by it (`attackAtFloor`, `bossPhasesAtFloor`); wind-ups stay the same so telegraphs stay readable.
- **Room size** stops growing after the campaign: the budget grows `endless.budgetPerFloor` per endless floor up to `endless.maxBudget`, and waves stay at `encounters.maxEnemiesPerWave`. Endless difficulty comes from enemy stats, not crowds (crowded rooms made deep floors lag).
- **Effect damage** (Thorns, Volatile and other `damageInRadius` procs; burn, poison and bleed ticks) is × `effectDamageScale(floor)`: 1 through the campaign, then it follows enemy HP. Chain lightning already scales with the hit that triggers it.
- **Player power** has a ceiling: a run spends at most 20 talent points (a full spec path plus a dip), gear stays inside its tier's item levels. The model puts that ceiling at floor 6 (`MODEL_ASSUMPTIONS.talentsMaxedByFloor`). Endless HP grows slower than campaign HP (`endless.hpPerFloorShare`) to match. After that, every bit of enemy growth is pure kill-time growth.

## Targets (`ENDLESS_TARGETS`)

| Target | Value | Why |
|--------|-------|-----|
| Kill time at floor 30 vs floor 3 | 1.5× to 6× | Endless must get harder, but players quit over sponges |
| Kill time on any endless floor vs floor 3 | ≥ 0.35× | Builds ramp to floor 6, so floors 4-10 dip; the dip shouldn't make endless trivial |
| Contact hits a full-defense build survives at floor 30 | ≥ 3 | Deaths should feel avoidable, not like one-shots |
| Effect damage share of enemy HP | = 1 on endless floors | Proc builds stay useful at depth |

Change a target only on purpose (a design decision), never to make a failing test pass.

## Steps to retune

1. **Read the current curve:** `packages/game/config/__snapshots__/balance-curve.md`. Columns: enemy and boss HP multipliers, best-case player damage, kill time (enemy HP over damage), kill time vs floor 3, toughest boss kill time, contact damage, hits to die (base hero, full-defense build), attack tempo, effect multiplier.
2. **Decide the symptom:** sponges (kill time vs campaign too high late), endless too easy (too low), one-shots (tank hits to die < 3), procs useless (effect share < 1).
3. **Change knobs in `BALANCE`**, not formulas, unless a formula has the wrong shape (compounding where it should be linear). Prefer adding new threats (budget, wave size, affixes, floor modifiers) over HP.
4. **Run the model:**
   ```
   pnpm --filter @kensai/game balance          # guardrails + snapshot check
   pnpm --filter @kensai/game balance:update   # rewrite the snapshot after an intended change
   ```
5. **Review the snapshot diff** in git and put the before and after rows for floors 3, 10, 20 and 30 in the PR description.
6. **Run the rest:** `pnpm turbo run test typecheck lint --filter=@kensai/game`. `config/scaling.test.ts` pins campaign values (floor 3 contact damage is 2); keep the campaign unchanged unless that is the goal.
7. **Play-test** a deep floor with the `qa` skill: `__TEST__.startRunWithSeed(seed, heroId, tier)` then `__TEST__.debug.jumpToFloor(20)` and fight a few rooms. The model is a best case; real runs are weaker.
8. **Changeset:** `@kensai/kensai` patch (gameplay), describing what players will feel.

## When content changes

New talents, gear bases or heroes change the ceiling automatically (the model reads them). Run `balance` after any such change: a strong new talent can push early endless floors below the 0.35 floor, and a new hero is checked on every tier.

If you add a new kind of player power the model doesn't read (a new stat, a hook that adds damage), add it to `playerDamageAt` or `statAt` in `balanceModel.ts` in the same PR.

## Gotchas

- The model mixes gear: each stat picks its best base per slot, so damage is a true ceiling, not one real loadout.
- Ranged heroes are rated by shots per second against the default 350 ms cooldown; Cavegirl reaches the 80 ms `rangedCooldown` cap and is the binding case for the early endless dip.
- Server validation regenerates floors from the same code, so `BALANCE` changes apply to new runs at once. Runs in progress at deploy keep the client's numbers; that only affects their feel, not validation (clear times use a constant minimum).
- Keep endless rooms small: raising `endless.maxBudget` or the wave size brings back the deep-floor lag. Retune damage, tempo or HP instead.
- The model's contact column covers only contact hits; projectiles and boss patterns get the same `endlessDamageMultiplier`.
