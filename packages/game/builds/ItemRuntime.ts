import type { GameplayHooks } from "../core/hooks";
import type { GameplayEffects } from "./effects";
import { itemEffectOf } from "../shared/loot/catalog";
import { itemBaseFor, loadoutItems, relicPower, type Loadout } from "../shared/loot/items";

/**
 * Subscribes the behavior of equipped items (the relic, and named uniques with
 * an effect) to the run's gameplay hooks. Stats go through the stat pipeline
 * instead (RunState applies them).
 */
export class ItemRuntime {
  private removeAll: Array<() => void> = [];

  constructor(
    private readonly hooks: GameplayHooks,
    private readonly effects: GameplayEffects
  ) {}

  equip(loadout: Loadout): void {
    this.dispose();
    for (const item of loadoutItems(loadout)) {
      const base = itemBaseFor(item);
      const effect = base === undefined ? undefined : itemEffectOf(base);
      if (effect === undefined) continue;
      // Same priority as talents: after the base game handlers.
      this.removeAll.push(this.hooks.register(effect.hooks(this.effects, relicPower(item)), 10));
    }
  }

  dispose(): void {
    for (const remove of this.removeAll) remove();
    this.removeAll = [];
  }
}
