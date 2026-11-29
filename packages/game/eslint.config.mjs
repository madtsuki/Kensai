import { defineConfig } from "eslint/config";
import { baseConfig } from "@kensai/config/eslint";

export default defineConfig([
  ...baseConfig,
  {
    // Runs must be reproducible from their seed: draw from RunState rng streams instead.
    files: ["**/*.ts"],
    ignores: ["**/*.test.ts"],
    rules: {
      "no-restricted-properties": [
        "error",
        { object: "Math", property: "random", message: "Use a RunState rng stream (core/rng.ts)." },
        { object: "Phaser.Math", property: "Between", message: "Use a RunState rng stream (core/rng.ts)." },
        { object: "Phaser.Math", property: "FloatBetween", message: "Use a RunState rng stream (core/rng.ts)." },
      ],
    },
  },
  {
    // One visual style: UI colors come from NEON and the *_STYLE objects in config/ui.ts
    // (see .agent/rules/ui-style.md). Black and white stay allowed for shadows and highlights.
    // DungeonScene is world space (status tints, telegraphs) and keeps its own colors.
    files: ["ui/**/*.ts", "scenes/**/*.ts"],
    ignores: ["**/*.test.ts", "ui/neon.ts", "scenes/DungeonScene.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "Literal[raw=/^0x(?!000000|ffffff|FFFFFF)[0-9a-fA-F]{6}$/]",
          message: "Use a NEON token or a *_STYLE value from config/ui.ts instead of a raw color (.agent/rules/ui-style.md).",
        },
        {
          selector: "Literal[value=/^#(?!000000|ffffff|FFFFFF)[0-9a-fA-F]{6}$/]",
          message: "Use a NEON.text token or a *_STYLE value from config/ui.ts instead of a raw color (.agent/rules/ui-style.md).",
        },
      ],
    },
  },
]);
