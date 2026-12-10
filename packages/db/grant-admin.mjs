// Make a madtsuki-signed-in Kensai account an admin (users.is_admin): `pnpm admin:grant`.
//
//   pnpm admin:grant                     the first account that signed in with madtsuki (local databases only)
//   pnpm admin:grant --email a@b.test    the account with that email (its madtsuki email)
//   pnpm admin:grant --email a@b.test --revoke
//   pnpm admin:grant --email a@b.test --remote   allow a non-local DATABASE_URL (e.g. production)
//
// Sign in with madtsuki on the site first, so the account exists. Guests are never made admins.
// DATABASE_URL comes from the shell, falling back to apps/website/.env.local, as in migrate.mjs.
import postgres from "postgres";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

const { values } = parseArgs({
  options: {
    email: { type: "string" },
    revoke: { type: "boolean", default: false },
    remote: { type: "boolean", default: false },
  },
});

if (!process.env.DATABASE_URL) {
  const localEnvFile = fileURLToPath(new URL("../../apps/website/.env.local", import.meta.url));
  if (existsSync(localEnvFile)) process.loadEnvFile(localEnvFile);
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("admin: no DATABASE_URL (shell or apps/website/.env.local)");
  process.exit(1);
}

const { hostname } = new URL(url);
const isLocal = LOCAL_HOSTS.has(hostname);
if (!isLocal && !values.remote) {
  console.error(`admin: ${hostname} is not a local database; pass --remote (with --email) to change it`);
  process.exit(1);
}
if (!isLocal && values.email === undefined) {
  console.error("admin: name the account with --email on a non-local database");
  process.exit(1);
}

const client = postgres(url, { max: 1, onnotice: () => {}, connect_timeout: 10 });
try {
  const [user] =
    values.email === undefined
      ? await client`
          SELECT u.id, u.email, u.display_name FROM users u
          JOIN accounts a ON a.user_id = u.id AND a.provider_id = 'madtsuki'
          WHERE NOT u.is_guest
          ORDER BY a.created_at ASC LIMIT 1`
      : await client`
          SELECT u.id, u.email, u.display_name FROM users u
          WHERE lower(u.email) = ${values.email.trim().toLowerCase()} AND NOT u.is_guest LIMIT 1`;
  if (user === undefined) {
    console.error(
      values.email === undefined
        ? "admin: no account has signed in with madtsuki yet; sign in on the site first"
        : `admin: no account with email ${values.email}`
    );
    process.exitCode = 1;
  } else {
    const isAdmin = !values.revoke;
    await client`UPDATE users SET is_admin = ${isAdmin}, updated_at = now() WHERE id = ${user.id}`;
    console.log(`admin: ${user.display_name} <${user.email}> is ${isAdmin ? "now an admin" : "no longer an admin"} (${hostname})`);
  }
} catch (error) {
  console.error("admin: could not update the database (is it running and migrated?)", error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await client.end();
}
