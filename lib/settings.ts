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
    return { aimMode, keybindings };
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
}

export function getAllKeyCodes(settings: GameSettings): number[] {
  const codes = Object.values(settings.keybindings);
  return [...new Set(codes)];
}
