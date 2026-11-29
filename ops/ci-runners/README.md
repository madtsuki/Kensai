# Self-hosted CI runners

Kensai's CI can run on self-hosted GitHub Actions runners in Docker on the same always-on Linux box as Copia's runners (`copia/ops/ci-runners/README.md`, which explains the design in full). Self-hosted minutes on a private repo are free, and warm local caches make jobs faster.

These are separate containers from Copia's. A self-hosted runner registers to one repository, and a personal account has no account-wide runners, so Copia's three runners can never take Kensai's jobs. Setting `CI_RUNNER` alone, without starting these runners, leaves every job waiting for a runner.

## Switching runners

`ci.yml` and `changeset.yml` run on `${{ vars.CI_RUNNER || 'ubuntu-latest' }}`:

| `CI_RUNNER` | Jobs run on |
| --- | --- |
| `copia-runners` | These runners (the normal setting once they are up) |
| Deleted | GitHub-hosted `ubuntu-latest`, which bills Actions minutes |

```bash
gh variable set CI_RUNNER --body copia-runners --repo adavila0703/Kensai   # our runners
gh variable delete CI_RUNNER --repo adavila0703/Kensai                     # GitHub-hosted
```

The label is `copia-runners`, like Copia's. Labels belong to a repository, so the two pools never mix; the shared name only keeps the variable the same in both repos.

A switch only moves jobs queued after it. If the runners are down and `CI_RUNNER` is set, jobs wait in the queue (up to 24 hours) instead of falling back; delete the variable, then cancel and re-run them.

`release.yml` and `version.yml` stay on `ubuntu-latest` on purpose. They hold `RELEASE_PR_TOKEN` and publish attested builds, and every job here can write the shared cache that a later job reads (Copia's README, "Known risks" 2). GitHub-hosted VMs start clean.

## What differs from Copia's runners

| | Copia | Kensai |
| --- | --- | --- |
| Compose project / image | `copia-ci-runners` / `copia-ci-runner:local` | `kensai-ci-runners` / `kensai-ci-runner:local` |
| Runners | `copia-runner-1` to `-3`, 12 GB each, cores 0-23 | `kensai-runner-1`, `-2`, 8 GB each, cores 0-15 (shared with Copia's, same low CPU weight) |
| Token file | `~/.config/copia-ci-runners/.env` | `~/.config/kensai-ci-runners/.env` |
| Cache volume | `copia-ci-runners_cache` | `kensai-ci-runners_cache`: `pnpm-store/`, `turbo/`, `ms-playwright/`, `git/kensai.git`, `work/<runner>/` |
| Extra in the image | — | Node 22 and Playwright's Chromium system libraries, because jobs have no sudo for `playwright install --with-deps` |

Everything else is the same: ephemeral runners (one job each, workspace wiped on restart), jobs as the unprivileged `runner` user without sudo, no Docker socket, a local git mirror seeded by `job-started.sh` and updated by `job-completed.sh`, and `actions/cache` skipped on self-hosted runners.

Memory: Copia's runners may take 36 GB and these 16 GB, more than the box has. They rarely peak together (Kensai's CI runs by hand), and the overflow goes to swap. If the desktop feels slow, delete `runner-2` from `compose.yml`.

## Setup

1. Create a fine-grained personal access token: <https://github.com/settings/personal-access-tokens/new>. Repository access: only `adavila0703/Kensai`. Permissions: **Administration → Read and write**, nothing else.
2. Put it in `~/.config/kensai-ci-runners/.env`, outside the repo:

   ```bash
   mkdir -p ~/.config/kensai-ci-runners
   cp ops/ci-runners/.env.example ~/.config/kensai-ci-runners/.env
   chmod 600 ~/.config/kensai-ci-runners/.env
   nano ~/.config/kensai-ci-runners/.env
   ```

3. Start the runners from any checkout of this repo:

   ```bash
   docker --context default compose -f ops/ci-runners/compose.yml up -d --build
   ```

4. Check that two runners show as **Idle**: <https://github.com/adavila0703/Kensai/settings/actions/runners>, or:

   ```bash
   gh api repos/adavila0703/Kensai/actions/runners --jq '.runners[] | "\(.name) \(.status) busy=\(.busy)"'
   ```

5. Send the workflows to them: `gh variable set CI_RUNNER --body copia-runners --repo adavila0703/Kensai`.

The repository is private, so only collaborators' workflows run here. Never attach these runners to a public repository, and keep workflows from fork pull requests off (Settings → Actions).

## Day to day

```bash
docker --context default compose -f ops/ci-runners/compose.yml logs -f --tail 50    # logs
docker --context default compose -f ops/ci-runners/compose.yml build --pull         # update the image
docker --context default compose -f ops/ci-runners/compose.yml up -d
docker --context default compose -f ops/ci-runners/compose.yml down                 # stop
docker --context default compose -f ops/ci-runners/compose.yml down -v              # stop and clear caches
```

After bumping `@playwright/test` by a minor version, bump `PLAYWRIGHT_VERSION` in `Dockerfile` and rebuild, in case Chromium needs a new system library.

When the token expires, create a new one, replace it in the `.env` file, and run `up -d --force-recreate`. For troubleshooting, see "When something is wrong" in Copia's README; the same checks apply with this compose file.
