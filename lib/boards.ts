import { createHmac } from "node:crypto";

export const BOARDS = ["daily", "weekly", "alltime"] as const;
export type Board = (typeof BOARDS)[number];

/** UTC date as YYYY-MM-DD. */
export function utcDate(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

/** Monday..Sunday (UTC) of the ISO week containing `day` (YYYY-MM-DD). */
export function weekRange(day: string): { readonly start: string; readonly end: string } {
  const date = new Date(`${day}T00:00:00Z`);
  const weekday = (date.getUTCDay() + 6) % 7; // Monday = 0
  const start = new Date(date.getTime() - weekday * 86_400_000);
  const end = new Date(start.getTime() + 6 * 86_400_000);
  return { start: utcDate(start), end: utcDate(end) };
}

const SEED_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/**
 * Seed for the daily run: the same for everyone on a UTC day, but unpredictable
 * before the day starts (HMAC with the server secret).
 */
export function dailySeed(day: string, secret: string): string {
  const digest = createHmac("sha256", secret).update(`daily:${day}`).digest();
  let seed = "D";
  for (let index = 0; index < 9; index += 1) {
    seed += SEED_ALPHABET[(digest[index] ?? 0) % SEED_ALPHABET.length] ?? "A";
  }
  return seed;
}

export function isValidDay(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
}
