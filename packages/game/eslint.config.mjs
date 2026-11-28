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
]);
