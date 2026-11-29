import type { GameplayHooks } from "../core/hooks";
import type { AugmentEffects } from "./effects";
import { itemBaseFor, relicPower, type Loadout } from "../shared/loot/items";

/**
 * Subscribes an equipped relic's behavior to the run's gameplay hooks. Weapon
 * and relic stats go through the stat pipeline instead (RunState applies them).
 */
export class ItemRuntime {
  private removeAll: Array<() => void> = [];

  constructor(
    private readonly hooks: GameplayHooks,
    private readonly effects: AugmentEffects
  ) {}

  equip(loadout: Loadout): void {
    this.dispose();
    const relic = loadout.relic;
    if (relic === null) return;
    const base = itemBaseFor(relic);
    if (base?.slot !== "relic") return;
    // Same priority as augments: after the base game handlers.
    this.removeAll.push(this.hooks.register(base.hooks(this.effects, relicPower(relic)), 10));
  }

  dispose(): void {
    for (const remove of this.removeAll) remove();
    this.removeAll = [];
  }
}
