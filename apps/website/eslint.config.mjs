import { defineConfig, globalIgnores } from "eslint/config";
import { baseConfig } from "@kensai/config/eslint";

const eslintConfig = defineConfig([
  ...baseConfig,
  {
    // Next.js and NextAuth require default exports.
    files: [
      "app/**/page.tsx",
      "app/**/layout.tsx",
      "app/**/not-found.tsx",
      "app/**/error.tsx",
      "app/**/global-error.tsx",
      "app/**/loading.tsx",
      "app/manifest.ts",
      "app/**/opengraph-image.tsx",
      "middleware.ts",
    ],
    rules: {
      "import/no-default-export": "off",
    },
  },
  globalIgnores(["public/assets/tilesets/**"]),
]);

export default eslintConfig;
