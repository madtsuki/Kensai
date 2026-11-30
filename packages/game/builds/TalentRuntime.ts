import type { GameplayHooks } from "../core/hooks";
import type { GameplayEffects } from "./effects";
import { treeNodes, type TalentTree } from "../content/talents";
import type { TalentBuild } from "../content/talentRules";

/**
 * Keeps the behaviors of learned talents (effect nodes, and the picked side of
 * choice nodes) subscribed to the run's gameplay hooks. Call `sync` whenever the
 * build changes; handlers are rebuilt with the new ranks.
 */
export class TalentRuntime {
  private removeAll: Array<() => void> = [];

  constructor(
    private readonly hooks: GameplayHooks,
    private readonly effects: GameplayEffects
  ) {}

  sync(tree: TalentTree, build: TalentBuild): void {
    this.dispose();
    for (const node of treeNodes(tree)) {
      const rank = build.ranks.get(node.id) ?? 0;
      if (rank <= 0) continue;
      // Talent effects run after base game handlers (priority 10).
      if (node.kind === "effect") this.removeAll.push(this.hooks.register(node.hooks(this.effects, rank), 10));
      if (node.kind === "choice") {
        const picked = node.options.find((option) => option.id === build.choices.get(node.id));
        if (picked !== undefined) this.removeAll.push(this.hooks.register(picked.hooks(this.effects), 10));
      }
    }
  }

  dispose(): void {
    for (const remove of this.removeAll) remove();
    this.removeAll = [];
  }
}
