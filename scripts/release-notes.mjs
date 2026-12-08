// Print one app's CHANGELOG.md section for one version, as the GitHub release body.
// Usage: node scripts/release-notes.mjs <kensai|website> 1.2.3
//
// changesets/changelog-github appends "Thanks @login!" to every entry. Maintainers' credits are
// dropped (they wrote most of it); outside contributors' stay.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// angelrdavila was adavila0703 before the account was renamed; older entries still credit the old login
const MAINTAINERS = new Set(["angelrdavila", "adavila0703"]);

const APPS = new Set(["kensai", "website"]);

const [app, version] = process.argv.slice(2);
if (!app || !APPS.has(app) || !version) {
  console.error("usage: node scripts/release-notes.mjs <kensai|website> <version>");
  process.exit(1);
}

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const lines = readFileSync(join(root, "apps", app, "CHANGELOG.md"), "utf8").split(/\r?\n/);
const start = lines.findIndex((line) => line.trim() === `## ${version}`);
if (start === -1) {
  console.error(`no "## ${version}" section in apps/${app}/CHANGELOG.md`);
  process.exit(1);
}
let end = lines.findIndex((line, index) => index > start && /^## /.test(line));
if (end === -1) end = lines.length;

const body = lines
  .slice(start + 1, end)
  .map((line) =>
    line.replace(/ Thanks (\[@([\w-]+)\]\([^)]*\)(, )?)+!/g, (credit) => {
      const logins = [...credit.matchAll(/\[@([\w-]+)\]\(([^)]*)\)/g)];
      const kept = logins.filter(([, login]) => !MAINTAINERS.has(login));
      return kept.length ? ` Thanks ${kept.map(([mention]) => mention).join(", ")}!` : "";
    }),
  )
  .join("\n")
  .trim();

console.log(body);
