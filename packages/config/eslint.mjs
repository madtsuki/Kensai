import { globalIgnores } from "eslint/config";
import nextConfig from "eslint-config-next";
import nextTs from "eslint-config-next/typescript";

/** Shared lint rules for every workspace package (see AGENT.md section 3). */
export const baseConfig = [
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
      // App Router only: there is no pages/ directory in any package.
      "@next/next/no-html-link-for-pages": "off",
    },
  },
  {
    // Tool configs require default exports.
    files: ["*.config.{ts,mjs,js}"],
    rules: {
      "import/no-default-export": "off",
    },
  },
  globalIgnores([
    ".next/**",
    ".turbo/**",
    "out/**",
    "build/**",
    "dist/**",
    "coverage/**",
    "playwright-report/**",
    "test-results/**",
    "next-env.d.ts",
    "node_modules/**",
  ]),
];
