type EventCallback = (...args: unknown[]) => void;

interface ListenerEntry {
  callback: EventCallback;
  context?: unknown;
}

interface EventMap {
  "current-scene-ready": [scene: Phaser.Scene];
  "game-state-changed": [];
  "game-over": [score: number, rank: number | null];
  "round-complete": [];
  "round-continue": [];
  "pause-requested": [];
  "pause-resume": [];
  "pause-quit": [];
}

class EventBusClass {
  private listeners: Map<string, ListenerEntry[]> = new Map();

  on<K extends keyof EventMap>(
    event: K,
    callback: (...args: EventMap[K]) => void,
    context?: unknown
  ): void;
  on(event: string, callback: EventCallback, context?: unknown): void {
    const entries = this.listeners.get(event) ?? [];
    entries.push({ callback, context });
    this.listeners.set(event, entries);
  }

  emit<K extends keyof EventMap>(event: K, ...args: EventMap[K]): void;
  emit(event: string, ...args: unknown[]): void {
    const entries = this.listeners.get(event) ?? [];
    entries.forEach(({ callback, context }) => {
      if (context !== undefined) {
        callback.call(context, ...args);
      } else {
        callback(...args);
      }
    });
  }

  removeListener(event: string, callback?: EventCallback) {
    if (!callback) {
      this.listeners.delete(event);
      return;
    }
    const entries = this.listeners.get(event) ?? [];
    const filtered = entries.filter((e) => e.callback !== callback);
    this.listeners.set(event, filtered);
  }
}

export const EventBus = new EventBusClass();
