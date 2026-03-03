type EventCallback = (...args: unknown[]) => void;

interface EventMap {
  "current-scene-ready": [scene: Phaser.Scene];
  "game-state-changed": [];
  "game-over": [score: number, rank: number | null];
}

class EventBusClass {
  private listeners: Map<string, EventCallback[]> = new Map();

  on<K extends keyof EventMap>(event: K, callback: (...args: EventMap[K]) => void): void;
  on(event: string, callback: EventCallback): void;
  on(event: string, callback: EventCallback): void {
    const callbacks = this.listeners.get(event) ?? [];
    callbacks.push(callback);
    this.listeners.set(event, callbacks);
  }

  emit<K extends keyof EventMap>(event: K, ...args: EventMap[K]): void;
  emit(event: string, ...args: unknown[]): void {
    const callbacks = this.listeners.get(event) ?? [];
    callbacks.forEach((cb) => cb(...args));
  }

  removeListener(event: string, callback?: EventCallback) {
    if (!callback) {
      this.listeners.delete(event);
      return;
    }
    const callbacks = this.listeners.get(event) ?? [];
    const idx = callbacks.indexOf(callback);
    if (idx >= 0) callbacks.splice(idx, 1);
    this.listeners.set(event, callbacks);
  }
}

export const EventBus = new EventBusClass();
