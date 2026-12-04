import { z } from "zod";
import { apiFetch } from "@kensai/api-client/apiFetch";

export const AIM_MODES = ["aim", "straight"] as const;
export type AimMode = (typeof AIM_MODES)[number];

export const AIM_MODE_TEXT: Readonly<Record<AimMode, { readonly label: string; readonly description: string }>> = {
  aim: { label: "Aim (mouse)", description: "Aim with the mouse cursor. Left click slashes and right click throws toward the cursor." },
  straight: { label: "Straight", description: "Shoot straight in the direction you are moving. Keyboard only." },
};

export const TOUCH_BUTTON_SIZES = ["small", "normal", "large"] as const;
export type TouchButtonSize = (typeof TOUCH_BUTTON_SIZES)[number];

/** On-screen button sizes (phones and tablets): label and scale of the default size. */
export const TOUCH_BUTTON_SIZE_TEXT: Readonly<Record<TouchButtonSize, { readonly label: string; readonly scale: number }>> = {
  small: { label: "Small", scale: 0.85 },
  normal: { label: "Normal", scale: 1 },
  large: { label: "Large", scale: 1.2 },
};

/** Volume after one step of a -/+ control, kept on 10% steps within 0-1. */
export function stepVolume(volume: number, direction: -1 | 1): number {
  return Math.min(1, Math.max(0, Math.round(volume * 10 + direction) / 10));
}

export const KEYBINDING_ACTIONS = [
  "moveUp",
  "moveDown",
  "moveLeft",
  "moveRight",
  "attack",
  "secondary",
  "dodge",
  "interact",
  "talents",
  "pause",
] as const;
export type KeybindingAction = (typeof KEYBINDING_ACTIONS)[number];

/** Names shown next to each binding, on the settings page and the in-game settings screen. */
export const KEYBINDING_LABELS: Readonly<Record<KeybindingAction, string>> = {
  moveUp: "Move Up",
  moveDown: "Move Down",
  moveLeft: "Move Left",
  moveRight: "Move Right",
  attack: "Attack (slash or throw, by hero)",
  secondary: "Ability (capstone talent)",
  dodge: "Dodge",
  interact: "Interact",
  talents: "Talent tree",
  pause: "Pause",
};

const keyCodeSchema = z.number().int().min(0).max(255);
const volumeSchema = z.number().min(0).max(1);

export const keybindingsSchema = z.object({
  moveUp: keyCodeSchema,
  moveDown: keyCodeSchema,
  moveLeft: keyCodeSchema,
  moveRight: keyCodeSchema,
  attack: keyCodeSchema,
  secondary: keyCodeSchema,
  dodge: keyCodeSchema,
  interact: keyCodeSchema,
  talents: keyCodeSchema,
  pause: keyCodeSchema,
});

export type Keybindings = z.infer<typeof keybindingsSchema>;

/** Single source of truth for settings validation (client storage + API). */
export const gameSettingsSchema = z.object({
  aimMode: z.enum(AIM_MODES),
  keybindings: keybindingsSchema,
  musicVolume: volumeSchema,
  sfxVolume: volumeSchema,
  screenShake: z.boolean(),
  /** Colorblind-friendly telegraphs: pulsing white instead of orange (the "!" shape is always shown). */
  highContrastTelegraphs: z.boolean().default(false),
  /** On-screen controls (touch devices): button size, and buttons on the left with the joystick on the right. */
  touchButtonSize: z.enum(TOUCH_BUTTON_SIZES).default("normal"),
  touchLeftHanded: z.boolean().default(false),
});

export type GameSettings = z.infer<typeof gameSettingsSchema>;

const STORAGE_KEY = "kensai-settings";

const DEFAULT_KEYBINDINGS: Keybindings = {
  moveUp: 87, // W
  moveDown: 83, // S
  moveLeft: 65, // A
  moveRight: 68, // D
  attack: 32, // Space (melee); left click also attacks in aim mode
  secondary: 69, // E (capstone ability); right click also uses it in aim mode
  dodge: 16, // Shift
  interact: 70, // F
  talents: 84, // T
  pause: 27, // Escape
};

export const DEFAULT_SETTINGS: GameSettings = {
  aimMode: "aim",
  keybindings: { ...DEFAULT_KEYBINDINGS },
  musicVolume: 0.7,
  sfxVolume: 0.7,
  screenShake: true,
  highContrastTelegraphs: false,
  touchButtonSize: "normal",
  touchLeftHanded: false,
};

/** Key names renamed between versions: old name -> new name. */
const LEGACY_KEYBINDING_NAMES: Readonly<Record<string, KeybindingAction>> = {
  shoot: "attack",
};

/**
 * Lenient parse used for locally stored settings: every field that is valid is kept,
 * every invalid or missing field falls back to its default.
 */
export function parseSettingsLenient(value: unknown): GameSettings {
  const strict = gameSettingsSchema.safeParse(value);
  if (strict.success) return strict.data;
  if (typeof value !== "object" || value === null) return cloneDefaults();

  const record: Record<string, unknown> = { ...value };
  const aimMode = z.enum(AIM_MODES).safeParse(record["aimMode"]);
  const musicVolume = volumeSchema.safeParse(record["musicVolume"]);
  const sfxVolume = volumeSchema.safeParse(record["sfxVolume"]);
  const touchButtonSize = z.enum(TOUCH_BUTTON_SIZES).safeParse(record["touchButtonSize"]);

  const keybindings: Keybindings = { ...DEFAULT_KEYBINDINGS };
  const rawBindings = record["keybindings"];
  if (typeof rawBindings === "object" && rawBindings !== null) {
    const bindingRecord: Record<string, unknown> = { ...rawBindings };
    for (const [legacyName, action] of Object.entries(LEGACY_KEYBINDING_NAMES)) {
      if (bindingRecord[action] === undefined) bindingRecord[action] = bindingRecord[legacyName];
    }
    for (const action of KEYBINDING_ACTIONS) {
      const parsed = keyCodeSchema.safeParse(bindingRecord[action]);
      if (parsed.success) keybindings[action] = parsed.data;
    }
  }

  return {
    aimMode: aimMode.success ? aimMode.data : DEFAULT_SETTINGS.aimMode,
    keybindings,
    musicVolume: musicVolume.success ? musicVolume.data : DEFAULT_SETTINGS.musicVolume,
    sfxVolume: sfxVolume.success ? sfxVolume.data : DEFAULT_SETTINGS.sfxVolume,
    screenShake: typeof record["screenShake"] === "boolean" ? record["screenShake"] : DEFAULT_SETTINGS.screenShake,
    highContrastTelegraphs:
      typeof record["highContrastTelegraphs"] === "boolean" ? record["highContrastTelegraphs"] : DEFAULT_SETTINGS.highContrastTelegraphs,
    touchButtonSize: touchButtonSize.success ? touchButtonSize.data : DEFAULT_SETTINGS.touchButtonSize,
    touchLeftHanded: typeof record["touchLeftHanded"] === "boolean" ? record["touchLeftHanded"] : DEFAULT_SETTINGS.touchLeftHanded,
  };
}

function cloneDefaults(): GameSettings {
  return { ...DEFAULT_SETTINGS, keybindings: { ...DEFAULT_KEYBINDINGS } };
}

const KEY_CODE_LABELS: Record<number, string> = {
  8: "Backspace",
  9: "Tab",
  13: "Enter",
  16: "Shift",
  17: "Ctrl",
  18: "Alt",
  27: "Escape",
  32: "Space",
  37: "Arrow Left",
  38: "Arrow Up",
  39: "Arrow Right",
  40: "Arrow Down",
};

export function keyCodeToLabel(code: number): string {
  const label = KEY_CODE_LABELS[code];
  if (label !== undefined) return label;
  const isLetter = code >= 65 && code <= 90;
  const isDigit = code >= 48 && code <= 57;
  if (isLetter || isDigit) return String.fromCharCode(code);
  return `Key ${code}`;
}

export function getSettings(): GameSettings {
  if (typeof window === "undefined") {
    return cloneDefaults();
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return cloneDefaults();
    const parsed: unknown = JSON.parse(raw);
    return parseSettingsLenient(parsed);
  } catch {
    return cloneDefaults();
  }
}

export function saveSettings(settings: GameSettings): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage can be full or disabled (private mode); the API copy still syncs.
  }
  scheduleSettingsSync(settings);
}

/** Slider drags and key rebinds save in bursts: send only the last change, once things settle (the API is rate limited). */
const SETTINGS_SYNC_DELAY_MS = 500;
let pendingSettingsSync: ReturnType<typeof setTimeout> | null = null;

function scheduleSettingsSync(settings: GameSettings): void {
  if (pendingSettingsSync !== null) clearTimeout(pendingSettingsSync);
  pendingSettingsSync = setTimeout(() => {
    pendingSettingsSync = null;
    void syncSettingsToApi(settings);
  }, SETTINGS_SYNC_DELAY_MS);
}

async function syncSettingsToApi(settings: GameSettings): Promise<void> {
  try {
    const response = await apiFetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(settings),
    });
    if (response.status === 401) return;
    if (!response.ok) {
      console.warn(`Settings sync failed: ${response.status}`);
    }
  } catch (error) {
    console.warn("Settings sync failed", error);
  }
}

const settingsResponseSchema = z.object({ settings: gameSettingsSchema });

export async function loadSettingsFromApi(): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    const response = await apiFetch("/api/settings");
    if (response.status === 401) return;
    if (!response.ok) {
      console.warn(`Settings load failed: ${response.status}`);
      return;
    }
    const data: unknown = await response.json();
    const parsed = settingsResponseSchema.safeParse(data);
    if (parsed.success) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed.data.settings));
    }
  } catch (error) {
    console.warn("Settings load failed", error);
  }
}

export async function getSettingsAsync(): Promise<GameSettings> {
  await loadSettingsFromApi();
  return getSettings();
}

/** Settings with every field reset, keybindings included (DEFAULT_SETTINGS shares its keybindings object). */
export function defaultSettings(): GameSettings {
  return cloneDefaults();
}

export function getAllKeyCodes(settings: GameSettings): number[] {
  const codes = Object.values(settings.keybindings);
  return [...new Set(codes)];
}
