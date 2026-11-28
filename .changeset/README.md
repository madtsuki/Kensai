# Changesets

Every pull request carries a changeset: a small markdown file here that names the bump and says,
for someone playing Kensai, what changed.

```bash
pnpm changeset          # pick the package(s), pick patch or minor, write the note
pnpm changeset --empty  # docs-only or internal change
```

Two packages have a version and a changelog. Pick by what the player sees, not where the code lives:

| Package | Version and changelog | For changes to |
|---------|-----------------------|----------------|
| `@kensai/kensai` (the game) | `apps/kensai/` | Gameplay: heroes, enemies, bosses, augments, talents, balance, controls, HUD, audio (mostly `packages/game`) |
| `@kensai/website` | `apps/website/` | The site: pages, accounts, leaderboards, profile, API, consent |

A change that is both (a new unlock bought on the profile page and used in the game) names both
packages in one changeset. The other packages are ignored.

CI refuses a PR without one. The "Release" pull request turns the pending changesets into each
app's `CHANGELOG.md` and next version. See [docs/RELEASING.md](../docs/RELEASING.md).
