// Wipe the local database and migrate it again: `pnpm db:reset`.
// Drops every table, type and the migration history (schemas `public` and `drizzle`), then runs
// migrate.mjs. Works with any local Postgres (docker compose, a standalone container, a native
// install). DATABASE_URL comes from the shell, falling back to apps/website/.env.local, as in migrate.mjs.
// Refuses anything but a local host, and never runs on Vercel. Sign in again and run `pnpm admin:grant` to get admin back.
import postgres from "postgres";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

if (process.env.VERCEL) {
  console.error("reset: refusing to run on Vercel");
  process.exit(1);
}

if (!process.env.DATABASE_URL) {
  const localEnvFile = fileURLToPath(new URL("../../apps/website/.env.local", import.meta.url));
  if (existsSync(localEnvFile)) process.loadEnvFile(localEnvFile);
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("reset: no DATABASE_URL (shell or apps/website/.env.local)");
  process.exit(1);
}

const { hostname, port, pathname } = new URL(url);
if (!LOCAL_HOSTS.has(hostname)) {
  console.error(`reset: refusing to wipe ${hostname}; only local databases can be reset`);
  process.exit(1);
}

const target = `${hostname}:${port || "5432"}${pathname}`;
const client = postgres(url, { max: 1, onnotice: () => {}, connect_timeout: 10 });
try {
  await client.unsafe("DROP SCHEMA IF EXISTS drizzle CASCADE; DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;");
  console.log(`reset: wiped ${target}`);
} catch (error) {
  console.error(`reset: could not wipe ${target} (is the database running?)`, error instanceof Error ? error.message : error);
  process.exit(1);
} finally {
  await client.end();
}

const migrateScript = fileURLToPath(new URL("./migrate.mjs", import.meta.url));
const result = spawnSync(process.execPath, [migrateScript], { stdio: "inherit", env: { ...process.env, DATABASE_URL: url } });
process.exit(result.status ?? 1);
