# Releasing

Kensai has two versions, managed with [changesets](https://github.com/changesets/changesets):

| | Version | Changelog | Tag | Ships |
|-|---------|-----------|-----|-------|
| **Game** (`@kensai/kensai`) | `apps/kensai/package.json` | `apps/kensai/CHANGELOG.md` | `game-vX.Y.Z` | GitHub release with the standalone game zipped for itch.io and CrazyGames (`release.yml`) |
| **Website** (`@kensai/website`) | `apps/website/package.json` | `apps/website/CHANGELOG.md` | `website-vX.Y.Z` | Vercel deploys only when a release bumps this version (`scripts/vercel-ignore-build.sh`, `docs/API_AND_DATABASE.md`); the tag marks the version, with no GitHub release |

Nothing is published to npm (every package is `"private": true`). The other packages are ignored.

## Every pull request

1. Make the change. Run `pnpm lint`, `pnpm typecheck` and `pnpm test`.
2. `pnpm changeset`: pick the package (the game for gameplay, the website for the site; both when
   a change is both, see `.changeset/README.md`), pick the bump, and write the note **as a player
   reads it** ("Bosses telegraph their dash", not "refactor BossBrain"). One changeset per
   player-visible change; a PR can have several. Docs-only or internal PRs: `pnpm changeset --empty`.
3. If the change needs anything from players at upgrade time (progress reset, a setting that
   changed meaning, a re-login), add an `**Upgrade:**` line to the changeset. It ends up in the
   changelog and, for the game, the GitHub release.
4. `changeset.yml` refuses a PR without a changeset. CI (`ci.yml`) runs by hand for now.

## Versions (before 1.0)

- **patch**: fixes, balance tweaks, small improvements, dependency updates.
- **minor**: new heroes, bosses, augments, modes, settings or pages; changed defaults; anything a
  player would call "new".
- **major**: reserved for 1.0. Until then, breaking changes are minor and say so in `**Upgrade:**`.

## Cutting a release

1. Merging to `main` runs `version.yml`, which keeps a **"Release game vX.Y.Z, website vA.B.C"**
   pull request open (only the apps with pending changesets). It bumps the versions, writes the
   changelogs and deletes the changesets. Review it like any PR: are the changelogs readable, are
   upgrade notes present.
2. Optionally build the game's release candidate first:
   `gh workflow run release --ref changeset-release/main` builds and attests both zips without
   publishing. Download them (`itch-dist`, `crazygames-dist`) and play one.
3. Merge. `version.yml` runs `pnpm release:tag`, which pushes `game-vX.Y.Z` and `website-vA.B.C`
   for each version that has no tag yet. A `game-v*` tag runs `release.yml`: it builds the
   standalone game for `itch` and `crazygames` (`pnpm build:game`), zips each
   (`kensai-X.Y.Z-itch.zip`, `kensai-X.Y.Z-crazygames.zip`), attests them
   (`gh attestation verify <zip> --owner adavila0703`) and publishes the GitHub release. The notes
   are the game's changelog section (`scripts/release-notes.mjs kensai X.Y.Z`; maintainers'
   "Thanks @…!" credits are dropped, outside contributors' stay).
4. Upload the zips to itch.io and CrazyGames (`docs/LAUNCH.md`).

By hand, without the workflow: `pnpm release:version` on `main`, commit, `pnpm release:tag`.

## A game release that failed

If `release.yml` fails on a tag, the tag exists but has no GitHub release. Re-running that run uses
the workflow as it was at the tag. Read the failed job's log first.

**The workflow or the runner** (a step in `release.yml`, a missing variable): fix it on `main`,
then publish the tag from there:

```bash
gh workflow run release --ref main -f tag=game-vX.Y.Z
```

That run builds the tag's own source with `main`'s workflow and publishes the release. It is
marked latest only if no newer game tag exists, and a tag that already has a release is refused.

**The tag's own source** (the game, a build script, a dependency): fix it on `main` with a changeset
and release the next patch version; the failed tag stays without a release. Say so in the next
changelog entry.

## Pre-releases

`pnpm changeset pre enter beta` on `main` (or a release branch); every release is then
`X.Y.Z-beta.N` and `release.yml` marks the GitHub release as a pre-release (tags containing `-`
after the version). `pnpm changeset pre exit` before the final release.

## Setup (once per repository)

Repository settings live outside the code, so this list is the record of them.

- `secrets.RELEASE_PR_TOKEN`: a fine-grained PAT with `contents: write` and `pull-requests: write` on
  this repository. Tags pushed with the default `GITHUB_TOKEN` do not trigger `release.yml`, so
  changesets/action (the Release PR) and `pnpm release:tag` use it.
- `vars.KENSAI_API_BASE_URL`: our site's origin (e.g. `https://kensai.example`), baked into the
  CrazyGames build. The release fails without it. Itch builds stay offline.
- Settings → Actions → General → "Workflow permissions": **Read repository contents**. Every
  workflow declares its own `permissions:`.
- Settings → Branches → `main`: require the `changeset` check.
