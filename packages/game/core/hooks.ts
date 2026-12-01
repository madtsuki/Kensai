/**
 * Typed gameplay hooks. Talents and items with behavior subscribe here.
 * Unlike EventBus (React <-> Phaser and scene <-> UI), hooks are per run and
 * run synchronously in priority order, so effects are deterministic.
 */

export interface HitContext {
  readonly targetId: string;
  readonly damage: number;
  readonly isCrit: boolean;
  readonly source: "melee" | "ranged" | "effect";
  readonly x: number;
  readonly y: number;
}

export interface KillContext {
  readonly targetId: string;
  readonly enemyId: string;
  readonly x: number;
  readonly y: number;
}

export interface DamagedContext {
  readonly amount: number;
  readonly sourceId: string;
}

export interface RoomContext {
  readonly roomId: string;
  readonly roomType: string;
}

export interface MeleeSwingContext {
  /** 0, 1, 2: the step of the combo (2 is the heavy third hit). */
  readonly comboIndex: number;
  readonly x: number;
  readonly y: number;
  /** Damage of the swing before crits. */
  readonly damage: number;
}

export interface PickupContext {
  readonly kind: string;
  readonly amount: number;
}

export interface GameplayHookMap {
  onHit: HitContext;
  onKill: KillContext;
  onDamaged: DamagedContext;
  onDodge: { readonly x: number; readonly y: number };
  onRoomEnter: RoomContext;
  onRoomClear: RoomContext;
  onFloorStart: { readonly floor: number };
  onPickup: PickupContext;
  onMeleeSwing: MeleeSwingContext;
}

export type HookName = keyof GameplayHookMap;
export type HookHandler<K extends HookName> = (context: GameplayHookMap[K]) => void;
export type HookHandlers = { readonly [K in HookName]?: HookHandler<K> };

interface Subscription {
  readonly handler: unknown;
  readonly priority: number;
  readonly order: number;
}

export class GameplayHooks {
  private subscriptions = new Map<HookName, Subscription[]>();
  private nextOrder = 0;

  /** Subscribe; lower priority runs first, ties run in subscription order. Returns an unsubscribe function. */
  on<K extends HookName>(name: K, handler: HookHandler<K>, priority = 0): () => void {
    const list = this.subscriptions.get(name) ?? [];
    list.push({ handler, priority, order: this.nextOrder });
    this.nextOrder += 1;
    list.sort((left, right) => left.priority - right.priority || left.order - right.order);
    this.subscriptions.set(name, list);
    return () => this.off(name, handler);
  }

  /** Subscribe every handler in a HookHandlers object. Returns one function that removes them all. */
  register(handlers: HookHandlers, priority = 0): () => void {
    const removers: Array<() => void> = [];
    const add = <K extends HookName>(name: K) => {
      const handler = handlers[name];
      if (handler !== undefined) removers.push(this.on(name, handler, priority));
    };
    add("onHit");
    add("onKill");
    add("onDamaged");
    add("onDodge");
    add("onRoomEnter");
    add("onRoomClear");
    add("onFloorStart");
    add("onPickup");
    add("onMeleeSwing");
    return () => removers.forEach((remove) => remove());
  }

  off<K extends HookName>(name: K, handler: HookHandler<K>): void {
    const list = this.subscriptions.get(name);
    if (list === undefined) return;
    this.subscriptions.set(
      name,
      list.filter((subscription) => subscription.handler !== handler)
    );
  }

  emit<K extends HookName>(name: K, context: GameplayHookMap[K]): void {
    const list = [...(this.subscriptions.get(name) ?? [])];
    for (const subscription of list) {
      if (typeof subscription.handler === "function") {
        Reflect.apply(subscription.handler, undefined, [context]);
      }
    }
  }

  count(name: HookName): number {
    return this.subscriptions.get(name)?.length ?? 0;
  }

  clear(): void {
    this.subscriptions.clear();
  }
}
