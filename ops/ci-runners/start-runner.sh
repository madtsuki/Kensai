#!/usr/bin/env bash
# Entry point for one Kensai CI runner container. Wraps the image's own
# /entrypoint.sh so every job starts from a clean workspace while the shared
# caches under /cache stay warm.
#
# The runner is ephemeral (EPHEMERAL=true): it takes one job, deregisters,
# and the container exits. `restart: always` starts it again, and this script
# runs first.
set -euo pipefail

# The workspace lives on the cache volume, next to the pnpm store, so
# `pnpm install` hardlinks packages instead of copying them (hardlinks cannot
# cross filesystems). One directory per runner: the runner docs say a
# workdir must never be shared.
export RUNNER_WORKDIR="/cache/work/${RUNNER_NAME:?RUNNER_NAME must be set}"

# Wipe the previous job's checkout, node_modules, and temp files. Ephemeral
# registration alone does not do this, because a restarted container keeps
# its filesystem.
rm -rf "$RUNNER_WORKDIR"
mkdir -p "$RUNNER_WORKDIR" /cache/pnpm-store /cache/turbo /cache/git /cache/ms-playwright
# Jobs and hooks run as `runner` (RUN_AS_ROOT=false), so it owns the caches.
# Top level only: everything inside was written by `runner` already.
chown runner:runner /cache/pnpm-store /cache/turbo /cache/git /cache/ms-playwright

# Keep the shared Turbo cache from growing without bound. Runs only on the
# first runner so the runners do not all walk the tree at once.
if [ "$RUNNER_NAME" = "${RUNNER_NAME_PRUNER:-kensai-runner-1}" ]; then
  find /cache/turbo -type f -mtime +14 -delete 2>/dev/null || echo "Turbo cache prune skipped: $?"
fi

# Job hooks: seed each checkout from the local git mirror and update it after.
export ACTIONS_RUNNER_HOOK_JOB_STARTED=/job-started.sh
export ACTIONS_RUNNER_HOOK_JOB_COMPLETED=/job-completed.sh

exec /entrypoint.sh ./bin/Runner.Listener run --startuptype service
