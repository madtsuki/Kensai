#!/bin/sh
# Vercel "Ignored Build Step" (apps/website/vercel.json ignoreCommand): exit 0 skips the
# deployment, exit 1 builds it. The website deploys only when a Release PR merged into main bumps
# its version (apps/website/package.json, docs/RELEASING.md). Every other push to main, and every
# pull request preview, is skipped.
set -u

if [ "${VERCEL_ENV:-}" != production ]; then
  echo "Skipping: ${VERCEL_ENV:-unknown} deployment (only website releases deploy)"
  exit 0
fi

version_at() {
  git show "$1:apps/website/package.json" 2>/dev/null | sed -n 's/^  "version": "\(.*\)",*$/\1/p'
}

current=$(version_at HEAD)
previous=$(version_at HEAD^)

# no parent in the clone, or an unreadable version: build rather than miss a release
if [ -z "$current" ] || [ -z "$previous" ]; then
  echo "Building: could not compare website versions (HEAD '$current', HEAD^ '$previous')"
  exit 1
fi

if [ "$current" = "$previous" ]; then
  echo "Skipping: website version unchanged ($current); not a website release"
  exit 0
fi

echo "Building: website release $previous -> $current"
exit 1
