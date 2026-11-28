/**
 * Display-name rules. Names are public on leaderboards, so they are short,
 * plain ASCII, and pass a basic profanity filter.
 */
export const DISPLAY_NAME_MIN = 3;
export const DISPLAY_NAME_MAX = 20;

const ALLOWED_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9 _-]*[A-Za-z0-9])?$/;

/** Prefixes used by generated names, so players can't impersonate guests or masked names. */
const RESERVED_PREFIXES = ["guest", "player-", "admin", "moderator", "kensai"];

/** Matched anywhere in the normalized name. Long, unambiguous words only. */
const BLOCKED_SUBSTRINGS = ["fuck", "shit", "bitch", "nigger", "nigga", "faggot", "retard", "whore", "rapist", "nazi", "hitler"];

/** Matched only as a whole word, to avoid false positives inside normal words. */
const BLOCKED_WORDS = ["ass", "cunt", "cunts", "fag", "dick", "cock", "slut", "kkk", "rape"];

const LEET: Readonly<Record<string, string>> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "8": "b", "9": "g", "$": "s", "@": "a" };

function normalize(text: string): string {
  return [...text.toLowerCase()].map((character) => LEET[character] ?? character).join("");
}

export function containsProfanity(name: string): boolean {
  const normalized = normalize(name);
  const lettersOnly = normalized.replace(/[^a-z]/g, "");
  const squashed = lettersOnly.replace(/(.)\1+/g, "$1");
  if (BLOCKED_SUBSTRINGS.some((word) => lettersOnly.includes(word) || squashed.includes(word))) return true;
  const words = normalized.split(/[^a-z]+/).filter((word) => word.length > 0);
  return words.some((word) => BLOCKED_WORDS.includes(word));
}

export type DisplayNameResult = { ok: true; name: string } | { ok: false; error: string };

export function validateDisplayName(raw: string): DisplayNameResult {
  const name = raw.trim().replace(/\s+/g, " ");
  if (name.length < DISPLAY_NAME_MIN || name.length > DISPLAY_NAME_MAX) {
    return { ok: false, error: `Name must be ${DISPLAY_NAME_MIN}-${DISPLAY_NAME_MAX} characters` };
  }
  if (!ALLOWED_PATTERN.test(name)) {
    return { ok: false, error: "Use letters, numbers, spaces, _ or -, starting and ending with a letter or number" };
  }
  const lower = name.toLowerCase();
  if (RESERVED_PREFIXES.some((prefix) => lower.startsWith(prefix))) {
    return { ok: false, error: "That name is reserved" };
  }
  if (containsProfanity(name)) return { ok: false, error: "Please pick a different name" };
  return { ok: true, name };
}

/** Best-effort conversion of a provider name (OAuth) into a valid display name, or null. */
export function sanitizeDisplayName(raw: string): string | null {
  const cleaned = raw
    .normalize("NFKD")
    .replace(/[^A-Za-z0-9 _-]/g, "")
    .trim()
    .slice(0, DISPLAY_NAME_MAX)
    .replace(/[ _-]+$/, "");
  const result = validateDisplayName(cleaned);
  return result.ok ? result.name : null;
}

/** Name shown on public boards for accounts that have not verified their email yet. */
export function maskedDisplayName(userId: string): string {
  return `Player-${userId.slice(0, 4).toUpperCase()}`;
}

function randomHexSuffix(): string {
  const bytes = new Uint8Array(2);
  crypto.getRandomValues(bytes);
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("").toUpperCase();
}

/** Name given to new guests. */
export function guestDisplayName(): string {
  return `Guest-${randomHexSuffix()}`;
}

/** Name for an OAuth account whose provider name isn't usable (see sanitizeDisplayName). */
export function generatedPlayerName(): string {
  return `Player-${randomHexSuffix()}`;
}

/** Display name for a new account from an OAuth profile. */
export function displayNameFromProvider(providerName: string | null | undefined): string {
  return (providerName ? sanitizeDisplayName(providerName) : null) ?? generatedPlayerName();
}
