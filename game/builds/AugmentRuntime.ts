import { getAugment } from "../content/augments";
import type { GameplayHooks } from "../core/hooks";
import type { AugmentEffects } from "./effects";

/**
 * Keeps augment behaviors subscribed to the run's gameplay hooks. Call `sync`
 * whenever the owned augments change; handlers are rebuilt with the new stacks.
 */
export class AugmentRuntime {
  private removeAll: Array<() => void> = [];

  constructor(
    private readonly hooks: GameplayHooks,
    private readonly effects: AugmentEffects
  ) {}

  sync(owned: ReadonlyMap<string, number>): void {
    this.dispose();
    for (const [id, stacks] of owned) {
      const augment = getAugment(id);
      if (augment?.hooks === undefined || stacks <= 0) continue;
      // Augment effects run after base game handlers (priority 10).
      this.removeAll.push(this.hooks.register(augment.hooks(this.effects, stacks), 10));
    }
  }

  dispose(): void {
    for (const remove of this.removeAll) remove();
    this.removeAll = [];
  }
}
