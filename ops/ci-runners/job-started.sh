#!/usr/bin/env bash
# Runner hook (ACTIONS_RUNNER_HOOK_JOB_STARTED): seed the job's workspace from
# the local git mirror before any step runs, so actions/checkout finds an
# existing repository and fetches only the commits it lacks. Without it,
# every `fetch-depth: 0` checkout downloads the whole history, and
# GitHub's download speed to this box swings from seconds to many minutes.
#
# `git clone --local` hardlinks the mirror's objects (same volume), so this
# takes about a second and no disk. Git objects are immutable, so a job can
# never change the mirror through those links.
# @see https://docs.github.com/en/actions/hosting-your-own-runners/managing-self-hosted-runners/running-scripts-before-or-after-a-job
set -euo pipefail

mirror=/cache/git/kensai.git
workspace="${GITHUB_WORKSPACE:?}"

if [ ! -d "$mirror" ]; then
  echo "No local git mirror yet; checkout downloads the full history this time."
  exit 0
fi
if [ -e "$workspace/.git" ]; then
  exit 0
fi

mkdir -p "$workspace"
# Shared lock: many jobs may read the mirror while job-completed.sh holds the
# exclusive lock to update it.
flock --shared /cache/git/lock \
  git clone --quiet --no-checkout --local "$mirror" "$workspace"
# actions/checkout reuses the repository only when origin is the repo's URL.
git -C "$workspace" remote set-url origin "https://github.com/${GITHUB_REPOSITORY:?}"
echo "Seeded $workspace from the local git mirror."
