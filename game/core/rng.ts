/**
 * Seeded, Phaser-free random number generation.
 *
 * A run has one seed. Each subsystem draws from its own named stream, so adding a
 * crit roll (combat) never changes the floor layout (layout). Streams are derived
 * from `${seed}:${streamName}` and are fully independent.
 */

export const RNG_STREAMS = ["layout", "spawns", "loot", "combat", "ai", "draft"] as const;
export type RngStreamName = (typeof RNG_STREAMS)[number];

export interface Rng {
  /** Float in [0, 1). */
  next(): number;
  /** Integer in [min, max] inclusive. */
  int(min: number, max: number): number;
  /** Float in [min, max). */
  float(min: number, max: number): number;
  /** True with the given probability (0..1). */
  chance(probability: number): boolean;
  /** Uniformly pick an element; throws on an empty array. */
  pick<T>(items: readonly T[]): T;
  /** Pick by weight; items with weight <= 0 are never picked. Throws if nothing is pickable. */
  weighted<T>(items: readonly T[], weightOf: (item: T) => number): T;
  /** Return a shuffled copy (Fisher-Yates). */
  shuffle<T>(items: readonly T[]): T[];
}

/** xmur3 string hash: turns a string into a stream of 32-bit seeds. */
function hashSeed(text: string): () => number {
  let hash = 1779033703 ^ text.length;
  for (let index = 0; index < text.length; index += 1) {
    hash = Math.imul(hash ^ text.charCodeAt(index), 3432918353);
    hash = (hash << 13) | (hash >>> 19);
  }
  return () => {
    hash = Math.imul(hash ^ (hash >>> 16), 2246822507);
    hash = Math.imul(hash ^ (hash >>> 13), 3266489909);
    hash ^= hash >>> 16;
    return hash >>> 0;
  };
}

/** sfc32: small, fast, good-quality 32-bit PRNG. */
function sfc32(seedA: number, seedB: number, seedC: number, seedD: number): () => number {
  let stateA = seedA;
  let stateB = seedB;
  let stateC = seedC;
  let counter = seedD;
  return () => {
    stateA >>>= 0;
    stateB >>>= 0;
    stateC >>>= 0;
    counter >>>= 0;
    let result = (stateA + stateB) | 0;
    stateA = stateB ^ (stateB >>> 9);
    stateB = (stateC + (stateC << 3)) | 0;
    stateC = (stateC << 21) | (stateC >>> 11);
    counter = (counter + 1) | 0;
    result = (result + counter) | 0;
    stateC = (stateC + result) | 0;
    return (result >>> 0) / 4294967296;
  };
}

export function createRng(seed: string): Rng {
  const nextSeed = hashSeed(seed);
  const source = sfc32(nextSeed(), nextSeed(), nextSeed(), nextSeed());
  // Discard the first outputs; sfc32 needs a few rounds to mix weak seeds.
  for (let warmup = 0; warmup < 12; warmup += 1) source();

  const rng: Rng = {
    next: source,
    int(min, max) {
      const low = Math.ceil(Math.min(min, max));
      const high = Math.floor(Math.max(min, max));
      return low + Math.floor(source() * (high - low + 1));
    },
    float(min, max) {
      return min + source() * (max - min);
    },
    chance(probability) {
      if (probability <= 0) return false;
      if (probability >= 1) return true;
      return source() < probability;
    },
    pick(items) {
      const item = items[Math.floor(source() * items.length)];
      if (item === undefined) throw new Error("Rng.pick: empty array");
      return item;
    },
    weighted(items, weightOf) {
      const total = items.reduce((sum, item) => sum + Math.max(0, weightOf(item)), 0);
      if (total <= 0) throw new Error("Rng.weighted: no item has positive weight");
      let remaining = source() * total;
      for (const item of items) {
        const weight = Math.max(0, weightOf(item));
        if (weight === 0) continue;
        if (remaining < weight) return item;
        remaining -= weight;
      }
      // Floating point edge: return the last pickable item.
      for (let index = items.length - 1; index >= 0; index -= 1) {
        const item = items[index];
        if (item !== undefined && weightOf(item) > 0) return item;
      }
      throw new Error("Rng.weighted: unreachable");
    },
    shuffle(items) {
      const copy = [...items];
      for (let index = copy.length - 1; index > 0; index -= 1) {
        const swapIndex = Math.floor(source() * (index + 1));
        const current = copy[index];
        const other = copy[swapIndex];
        if (current === undefined || other === undefined) continue;
        copy[index] = other;
        copy[swapIndex] = current;
      }
      return copy;
    },
  };
  return rng;
}

export interface RunRng {
  readonly seed: string;
  stream(name: RngStreamName): Rng;
}

export function createRunRng(seed: string): RunRng {
  const streams = new Map<RngStreamName, Rng>();
  return {
    seed,
    stream(name) {
      const existing = streams.get(name);
      if (existing !== undefined) return existing;
      const created = createRng(`${seed}:${name}`);
      streams.set(name, created);
      return created;
    },
  };
}

const SEED_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** A fresh human-readable seed from the platform's crypto RNG (not for gameplay rolls). */
export function generateSeed(length = 10): string {
  const bytes = new Uint8Array(length);
  globalThis.crypto.getRandomValues(bytes);
  let seed = "";
  for (const byte of bytes) {
    seed += SEED_ALPHABET[byte % SEED_ALPHABET.length] ?? "A";
  }
  return seed;
}
