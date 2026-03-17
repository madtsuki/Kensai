export type AimMode = "aim" | "straight";

export type KeybindingAction =
  | "moveUp"
  | "moveDown"
  | "moveLeft"
  | "moveRight"
  | "shoot"
  | "pause";

export interface Keybindings {
  moveUp: number;
  moveDown: number;
  moveLeft: number;
  moveRight: number;
  shoot: number;
  pause: number;
}

export interface GameSettings {
  aimMode: AimMode;
  keybindings: Keybindings;
  musicVolume: number;
  sfxVolume: number;
}

const STORAGE_KEY = "kensai-settings";

const DEFAULT_KEYBINDINGS: Keybindings = {
  moveUp: 87, // W
  moveDown: 83, // S
  moveLeft: 65, // A
  moveRight: 68, // D
  shoot: 32, // Space
  pause: 27, // Escape
};

export const DEFAULT_SETTINGS: GameSettings = {
  aimMode: "aim",
  keybindings: { ...DEFAULT_KEYBINDINGS },
  musicVolume: 0.7,
  sfxVolume: 0.7,
};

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
  65: "A",
  66: "B",
  67: "C",
  68: "D",
  69: "E",
  70: "F",
  71: "G",
  72: "H",
  73: "I",
  74: "J",
  75: "K",
  76: "L",
  77: "M",
  78: "N",
  79: "O",
  80: "P",
  81: "Q",
  82: "R",
  83: "S",
  84: "T",
  85: "U",
  86: "V",
  87: "W",
  88: "X",
  89: "Y",
  90: "Z",
};

export function keyCodeToLabel(code: number): string {
  return KEY_CODE_LABELS[code] ?? `Key ${code}`;
}

export function getSettings(): GameSettings {
  if (typeof window === "undefined") {
    return DEFAULT_SETTINGS;
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return DEFAULT_SETTINGS;
    const aimModeVal = Object.getOwnPropertyDescriptor(parsed, "aimMode")
      ?.value;
    const aimMode = aimModeVal === "straight" ? "straight" : "aim";
    const keybindingsVal = Object.getOwnPropertyDescriptor(
      parsed,
      "keybindings"
    )?.value;
    const KEYBINDING_KEYS: (keyof Keybindings)[] = [
      "moveUp",
      "moveDown",
      "moveLeft",
      "moveRight",
      "shoot",
      "pause",
    ];
    const keybindings: Keybindings = { ...DEFAULT_KEYBINDINGS };
    if (typeof keybindingsVal === "object" && keybindingsVal !== null) {
      for (const key of KEYBINDING_KEYS) {
        const val = Object.getOwnPropertyDescriptor(keybindingsVal, key)
          ?.value;
        if (typeof val === "number") keybindings[key] = val;
      }
    }
    const musicVolumeVal = Object.getOwnPropertyDescriptor(parsed, "musicVolume")
      ?.value;
    const sfxVolumeVal = Object.getOwnPropertyDescriptor(parsed, "sfxVolume")
      ?.value;
    const musicVolume =
      typeof musicVolumeVal === "number" && musicVolumeVal >= 0 && musicVolumeVal <= 1
        ? musicVolumeVal
        : 0.7;
    const sfxVolume =
      typeof sfxVolumeVal === "number" && sfxVolumeVal >= 0 && sfxVolumeVal <= 1
        ? sfxVolumeVal
        : 0.7;
    return { aimMode, keybindings, musicVolume, sfxVolume };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: GameSettings): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
  syncSettingsToApi(settings);
}

async function syncSettingsToApi(settings: GameSettings): Promise<void> {
  try {
    const res = await fetch("/api/settings", {
      method: "PUT",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(settings),
    });
    if (res.status === 401 || res.status === 404) return;
    if (!res.ok) throw new Error(`API error: ${res.status}`);
  } catch {
    // Ignore - settings are in localStorage
  }
}

function isValidGameSettings(value: unknown): value is GameSettings {
  if (typeof value !== "object" || value === null) return false;
  const aimMode = Object.getOwnPropertyDescriptor(value, "aimMode")?.value;
  if (aimMode !== "aim" && aimMode !== "straight") return false;
  const keybindings = Object.getOwnPropertyDescriptor(value, "keybindings")
    ?.value;
  if (typeof keybindings !== "object" || keybindings === null) return false;
  const keys = [
    "moveUp",
    "moveDown",
    "moveLeft",
    "moveRight",
    "shoot",
    "pause",
  ] as const;
  for (const key of keys) {
    const val = Object.getOwnPropertyDescriptor(keybindings, key)?.value;
    if (typeof val !== "number") return false;
  }
  const musicVolume = Object.getOwnPropertyDescriptor(value, "musicVolume")
    ?.value;
  const sfxVolume = Object.getOwnPropertyDescriptor(value, "sfxVolume")?.value;
  return (
    typeof musicVolume === "number" &&
    musicVolume >= 0 &&
    musicVolume <= 1 &&
    typeof sfxVolume === "number" &&
    sfxVolume >= 0 &&
    sfxVolume <= 1
  );
}

export async function loadSettingsFromApi(): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    const res = await fetch("/api/settings", { credentials: "include" });
    if (res.status === 401 || res.status === 404) return;
    if (!res.ok) throw new Error(`API error: ${res.status}`);
    const data: unknown = await res.json();
    const settings =
      typeof data === "object" &&
      data !== null &&
      "settings" in data
        ? Object.getOwnPropertyDescriptor(data, "settings")?.value
        : undefined;
    if (settings && isValidGameSettings(settings)) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    }
  } catch {
    // Ignore - keep existing localStorage
  }
}

export async function getSettingsAsync(): Promise<GameSettings> {
  await loadSettingsFromApi();
  return getSettings();
}

export function getAllKeyCodes(settings: GameSettings): number[] {
  const codes = Object.values(settings.keybindings);
  return [...new Set(codes)];
}
