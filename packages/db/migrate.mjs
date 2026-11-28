// Apply pending Drizzle migrations (migrations/). Runs in the Vercel build
// (`pnpm vercel-build` in apps/website) so every deploy migrates its own database, and locally
// before `pnpm dev` (with --dev) or by hand with `pnpm db:migrate`. Without DATABASE_URL it skips (CI builds).
// Locally, DATABASE_URL falls back to apps/website/.env.local.
// --dev: a failed migration (e.g. the database is not running) only warns, so the dev server still starts.
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const devMode = process.argv.includes("--dev");
const environment = process.env.VERCEL_ENV ?? "local";

if (!process.env.DATABASE_URL && !process.env.VERCEL) {
  const localEnvFile = fileURLToPath(new URL("../../apps/website/.env.local", import.meta.url));
  if (existsSync(localEnvFile)) {
    process.loadEnvFile(localEnvFile);
  }
}

const url = process.env.DATABASE_URL;

if (!url) {
  if (environment === "production") {
    console.error("migrate: DATABASE_URL is required for production deploys");
    process.exit(1);
  }
  console.log(`migrate: no DATABASE_URL (${environment}), skipping`);
  process.exit(0);
}

const client = postgres(url, { max: 1, onnotice: () => {}, connect_timeout: devMode ? 5 : 30 });
try {
  await migrate(drizzle(client), { migrationsFolder: fileURLToPath(new URL("./migrations", import.meta.url)) });
  console.log(`migrate: database is up to date (${environment})`);
} catch (error) {
  if (devMode) {
    const cause = error instanceof Error && error.cause instanceof Error ? error.cause : error;
    const reason = cause instanceof Error ? cause.message || ("code" in cause ? cause.code : cause.name) : cause;
    console.warn("migrate: failed, starting dev anyway (is the database running?):", reason);
  } else {
    console.error("migrate: failed", error);
    process.exitCode = 1;
  }
} finally {
  await client.end();
}
