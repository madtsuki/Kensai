// Apply pending Drizzle migrations (migrations/). Runs in the Vercel build
// (`pnpm vercel-build` in apps/website) so every deploy migrates its own database, and can be run
// locally with `pnpm db:migrate`. Without DATABASE_URL it skips (CI builds).
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { fileURLToPath } from "node:url";

const url = process.env.DATABASE_URL;
const environment = process.env.VERCEL_ENV ?? "local";

if (!url) {
  if (environment === "production") {
    console.error("migrate: DATABASE_URL is required for production deploys");
    process.exit(1);
  }
  console.log(`migrate: no DATABASE_URL (${environment}), skipping`);
  process.exit(0);
}

const client = postgres(url, { max: 1, onnotice: () => {} });
try {
  await migrate(drizzle(client), { migrationsFolder: fileURLToPath(new URL("./migrations", import.meta.url)) });
  console.log(`migrate: database is up to date (${environment})`);
} catch (error) {
  console.error("migrate: failed", error);
  process.exitCode = 1;
} finally {
  await client.end();
}
