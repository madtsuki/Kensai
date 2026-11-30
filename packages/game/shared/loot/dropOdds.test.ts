import { describe, expect, it } from "vitest";
import { createRng } from "../../core/rng";
import { BALANCE } from "../../content/balance";
import type { DropContext } from "./dropTable";
import { dropOddsKey, dropRarities, killDropChance, singleDropOdds } from "./dropOdds";
import { rollItem } from "./rollDrops";

const CONTEXTS: readonly DropContext[] = [
  { tier: 1, floor: 1, source: "enemy" },
  { tier: 3, floor: 5, source: "elite" },
  { tier: 5, floor: 12, source: "boss:giant_red_samurai" },
];

function total(odds: ReadonlyMap<string, number>): number {
  return [...odds.values()].reduce((sum, value) => sum + value, 0);
}

describe("singleDropOdds", () => {
  it("sums to 1 at every spot", () => {
    for (const context of CONTEXTS) expect(total(singleDropOdds(context))).toBeCloseTo(1, 9);
  });

  it("matches the drop rolls", () => {
    const samples = 40000;
    for (const context of CONTEXTS) {
      const rng = createRng(`odds:${context.source}:${context.tier}`);
      const counts = new Map<string, number>();
      for (let index = 0; index < samples; index += 1) {
        const { item } = rollItem(rng, context, dropRarities(context));
        const key = dropOddsKey(item.baseId, item.rarity);
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
      for (const [key, chance] of singleDropOdds(context)) {
        // Within 4.5 standard deviations of a binomial count.
        const spread = 4.5 * Math.sqrt(samples * chance * (1 - chance)) + 2;
        expect(Math.abs((counts.get(key) ?? 0) - samples * chance), key).toBeLessThan(spread);
      }
    }
  });

  it("never drops common from a boss", () => {
    const odds = singleDropOdds({ tier: 1, floor: 1, source: "boss:giant_slime" });
    expect(odds.get(dropOddsKey("katana", "common")) ?? 0).toBe(0);
  });
});

describe("killDropChance", () => {
  it("scales an enemy's share by its carry chance", () => {
    const context: DropContext = { tier: 1, floor: 1, source: "enemy" };
    const share = singleDropOdds(context).get(dropOddsKey("katana", "common")) ?? 0;
    expect(killDropChance(context, "katana", "common")).toBeCloseTo(share * BALANCE.loot.enemyDropChance, 12);
  });
});
