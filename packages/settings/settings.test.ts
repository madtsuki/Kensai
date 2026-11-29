import { describe, expect, it } from "vitest";
import {
  DEFAULT_SETTINGS,
  defaultSettings,
  KEYBINDING_ACTIONS,
  KEYBINDING_LABELS,
  stepVolume,
  gameSettingsSchema,
  getAllKeyCodes,
  keyCodeToLabel,
  parseSettingsLenient,
} from "./settings";

describe("gameSettingsSchema", () => {
  it("accepts the defaults", () => {
    expect(gameSettingsSchema.safeParse(DEFAULT_SETTINGS).success).toBe(true);
  });

  it("rejects out-of-range volume", () => {
    const result = gameSettingsSchema.safeParse({ ...DEFAULT_SETTINGS, musicVolume: 2 });
    expect(result.success).toBe(false);
  });

  it("rejects unknown aim mode", () => {
    const result = gameSettingsSchema.safeParse({ ...DEFAULT_SETTINGS, aimMode: "auto" });
    expect(result.success).toBe(false);
  });
});

describe("parseSettingsLenient", () => {
  it("returns defaults for garbage", () => {
    expect(parseSettingsLenient("nope")).toEqual(DEFAULT_SETTINGS);
    expect(parseSettingsLenient(null)).toEqual(DEFAULT_SETTINGS);
  });

  it("keeps valid fields and replaces invalid ones", () => {
    const parsed = parseSettingsLenient({
      aimMode: "straight",
      musicVolume: 5,
      keybindings: { moveUp: 38, attack: "space" },
    });
    expect(parsed.aimMode).toBe("straight");
    expect(parsed.musicVolume).toBe(DEFAULT_SETTINGS.musicVolume);
    expect(parsed.keybindings.moveUp).toBe(38);
    expect(parsed.keybindings.attack).toBe(DEFAULT_SETTINGS.keybindings.attack);
  });

  it("defaults accessibility options for older saved settings", () => {
    const parsed = parseSettingsLenient({ aimMode: "aim", musicVolume: 0.2 });
    expect(parsed.highContrastTelegraphs).toBe(false);
    expect(parsed.screenShake).toBe(true);
  });

  it("defaults touch controls for older saved settings and keeps valid ones", () => {
    const older = gameSettingsSchema.parse({ ...DEFAULT_SETTINGS, touchButtonSize: undefined, touchLeftHanded: undefined });
    expect(older.touchButtonSize).toBe("normal");
    expect(older.touchLeftHanded).toBe(false);
    const lenient = parseSettingsLenient({ touchButtonSize: "huge", touchLeftHanded: true });
    expect(lenient.touchButtonSize).toBe("normal");
    expect(lenient.touchLeftHanded).toBe(true);
    expect(parseSettingsLenient({ touchButtonSize: "large" }).touchButtonSize).toBe("large");
  });

  it("migrates the legacy shoot binding to attack", () => {
    const parsed = parseSettingsLenient({ keybindings: { shoot: 75 } });
    expect(parsed.keybindings.attack).toBe(75);
  });

  it("does not share the defaults object", () => {
    const parsed = parseSettingsLenient(undefined);
    parsed.keybindings.moveUp = 1;
    expect(DEFAULT_SETTINGS.keybindings.moveUp).toBe(87);
  });
});

describe("keyCodeToLabel", () => {
  it("labels letters, digits, named keys and unknown codes", () => {
    expect(keyCodeToLabel(87)).toBe("W");
    expect(keyCodeToLabel(49)).toBe("1");
    expect(keyCodeToLabel(32)).toBe("Space");
    expect(keyCodeToLabel(200)).toBe("Key 200");
  });
});

describe("getAllKeyCodes", () => {
  it("deduplicates key codes", () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      keybindings: { ...DEFAULT_SETTINGS.keybindings, attack: 87 },
    };
    expect(getAllKeyCodes(settings).filter((code) => code === 87)).toHaveLength(1);
  });
});

describe("stepVolume", () => {
  it("moves in 10% steps and stays within 0-1", () => {
    expect(stepVolume(0.7, 1)).toBe(0.8);
    expect(stepVolume(0.7, -1)).toBe(0.6);
    expect(stepVolume(1, 1)).toBe(1);
    expect(stepVolume(0, -1)).toBe(0);
    expect(stepVolume(0.33, 1)).toBe(0.4);
  });
});

describe("defaultSettings", () => {
  it("returns a fresh copy each time", () => {
    const first = defaultSettings();
    first.keybindings.attack = 1;
    expect(defaultSettings().keybindings.attack).toBe(DEFAULT_SETTINGS.keybindings.attack);
    expect(DEFAULT_SETTINGS.keybindings.attack).not.toBe(1);
  });

  it("labels every keybinding action", () => {
    for (const action of KEYBINDING_ACTIONS) expect(KEYBINDING_LABELS[action].length).toBeGreaterThan(0);
  });
});
