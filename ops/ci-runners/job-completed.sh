#!/usr/bin/env bash
# Runner hook (ACTIONS_RUNNER_HOOK_JOB_COMPLETED): copy the commits this job
# fetched into the local git mirror, so the next job's checkout starts from
# them (see job-started.sh). A local fetch, so it needs no GitHub token and
# no network.
set -euo pipefail

mirror=/cache/git/kensai.git
workspace="${GITHUB_WORKSPACE:-}"

if [ -z "$workspace" ] || [ ! -d "$workspace/.git" ]; then
  exit 0
fi
# A shallow checkout (`fetch-depth: 1`) has no history to give, and git
# refuses to fetch from it into a full repository.
if [ "$(git -C "$workspace" rev-parse --is-shallow-repository)" = "true" ]; then
  exit 0
fi

mkdir -p /cache/git
update_mirror() {
  if [ ! -d "$mirror" ]; then
    git init --quiet --bare "$mirror"
    # job-started.sh clones the mirror's HEAD; it must name a real branch or
    # checkout cannot reset the seeded repository and downloads it again.
    git -C "$mirror" symbolic-ref HEAD refs/heads/main
  fi
  # `^…/HEAD` (a negative refspec): a clone's origin/HEAD would otherwise
  # become a branch named HEAD in the mirror.
  git -C "$mirror" fetch --quiet "$workspace" \
    '+refs/remotes/origin/*:refs/heads/*' '^refs/remotes/origin/HEAD' \
    '+refs/tags/*:refs/tags/*'
}

# A failed update only means the next job downloads more, so it must not fail
# the job; log it and move on.
if ! (flock 9 && update_mirror) 9>/cache/git/lock; then
  echo "::warning title=Git mirror not updated::job-completed.sh could not update $mirror; the next checkout downloads more."
fi
