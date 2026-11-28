import { defineConfig, globalIgnores } from "eslint/config";
import nextConfig from "eslint-config-next";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextConfig,
  ...nextTs,
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/consistent-type-assertions": [
        "error",
        { assertionStyle: "never" },
      ],
      "@typescript-eslint/no-unused-vars": "error",
      "import/no-default-export": "error",
    },
  },
  {
    // Runs must be reproducible from their seed: draw from RunState rng streams instead.
    files: ["game/**/*.ts"],
    ignores: ["game/**/*.test.ts"],
    rules: {
      "no-restricted-properties": [
        "error",
        { object: "Math", property: "random", message: "Use a RunState rng stream (game/core/rng.ts)." },
        { object: "Phaser.Math", property: "Between", message: "Use a RunState rng stream (game/core/rng.ts)." },
        { object: "Phaser.Math", property: "FloatBetween", message: "Use a RunState rng stream (game/core/rng.ts)." },
      ],
    },
  },
  {
    // Next.js, NextAuth and tool configs require default exports.
    files: [
      "app/**/page.tsx",
      "app/**/layout.tsx",
      "app/**/not-found.tsx",
      "app/**/error.tsx",
      "app/**/global-error.tsx",
      "app/**/loading.tsx",
      "middleware.ts",
      "*.config.{ts,mjs,js}",
    ],
    rules: {
      "import/no-default-export": "off",
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "coverage/**",
    "dist-game/**",
    "playwright-report/**",
    "test-results/**",
    "next-env.d.ts",
    "node_modules/**",
    "assets/tilesets/*.tsx",
    "public/assets/tilesets/**",
  ]),
]);

export default eslintConfig;
