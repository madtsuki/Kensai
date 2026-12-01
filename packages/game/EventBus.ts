import type * as Phaser from "phaser";

export interface EventMap {
  "current-scene-ready": [scene: Phaser.Scene];
  "game-state-changed": [];
  "game-over": [score: number, rank: number | null];
  "floor-complete": [];
  "floor-continue": [];
  /** A talent point was spent (RunState → DungeonScene resubscribes talent effects). */
  "talents-changed": [];
  /** The capstone ability on the secondary button, or null (DungeonScene → HUD and touch controls). */
  "ability-changed": [ability: import("./content/abilities").AbilityId | null];
  "revive-offered": [];
  "revive-chosen": [accepted: boolean];
  "revive-ad-playing": [];
  /** The revive flow ended (revived or not); UIScene closes its prompt. */
  "revive-resolved": [];
  "tutorial-started": [attackStyle: import("./content/types").AttackStyle];
  "tutorial-progress": [step: import("./content/tutorial").TutorialStep];
  "tutorial-finished": [];
  "talents-opened": [];
  "talents-closed": [];
  "boss-health": [bossId: string, hp: number, maxHp: number];
  "boss-defeated": [bossId: string];
  /** A medal was earned (RunState → UIScene toast). */
  "medal-earned": [medal: import("./shared/medals").MedalId];
  /** A boss clear banked the floor's loot (server preview; granted on submit). */
  "loot-banked": [floor: number, drops: readonly import("./shared/loot/items").ItemRoll[]];
  /** A carried item fell to the ground (RunState → DungeonScene spawns it). */
  "loot-dropped": [items: readonly import("./state/RoomLoot").FallenItem[]];
  /** The player picked an item up off the ground (DungeonScene → UIScene toast). */
  "item-picked-up": [item: import("./shared/loot/items").ItemRoll];
  /** The item under the mouse or next to the player, at a screen point, or null (DungeonScene → UIScene tooltip). */
  "item-hover": [item: import("./shared/loot/items").ItemRoll | null, screenX: number, screenY: number];
  "pause-requested": [];
  /** The page hid the game (site navigation): a run in progress pauses (React → DungeonScene). */
  "game-hidden": [];
  /** The Armory opened from the pause menu closed; the pause menu shows again. */
  "armory-closed": [];
  /** The run wears new gear (RunState.setLoadout). */
  "loadout-changed": [];
  "pause-resume": [];
  "pause-quit": [];
}

export type EventName = keyof EventMap;
type Listener<K extends EventName> = (...args: EventMap[K]) => void;

interface ListenerEntry {
  readonly callback: unknown;
  readonly context: unknown;
}

/** Typed pub/sub for React <-> Phaser and scene <-> UI communication. */
class EventBusClass {
  private listeners = new Map<EventName, ListenerEntry[]>();

  on<K extends EventName>(event: K, callback: Listener<K>, context?: unknown): void {
    const entries = this.listeners.get(event) ?? [];
    entries.push({ callback, context });
    this.listeners.set(event, entries);
  }

  emit<K extends EventName>(event: K, ...args: EventMap[K]): void {
    const entries = [...(this.listeners.get(event) ?? [])];
    for (const entry of entries) {
      if (typeof entry.callback === "function") {
        Reflect.apply(entry.callback, entry.context, args);
      }
    }
  }

  /** Remove one callback, or every listener for the event when no callback is given. */
  removeListener<K extends EventName>(event: K, callback?: Listener<K>): void {
    if (callback === undefined) {
      this.listeners.delete(event);
      return;
    }
    const entries = this.listeners.get(event) ?? [];
    this.listeners.set(
      event,
      entries.filter((entry) => entry.callback !== callback)
    );
  }

  listenerCount(event: EventName): number {
    return this.listeners.get(event)?.length ?? 0;
  }
}

export const EventBus = new EventBusClass();
