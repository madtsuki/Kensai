#!/bin/sh
# Tag the current commit with each versioned app's version and push the new tags:
#   game-v1.2.3     apps/kensai/package.json   (release.yml builds the zips and the GitHub release)
#   website-v1.2.3  apps/website/package.json  (marks what Vercel deployed; no GitHub release)
# A version that already has its tag is skipped. Run by the "version" workflow after a "Release" PR
# merges, or by hand after `pnpm release:version` on main.
set -eu
cd "$(dirname "$0")/.."
[ -z "$(git status --porcelain)" ] || { echo "working tree not clean"; exit 1; }
for entry in game:kensai website:website; do
  prefix=${entry%%:*}
  app=${entry#*:}
  version=$(node -p "require('./apps/$app/package.json').version")
  tag="$prefix-v$version"
  if git rev-parse -q --verify "refs/tags/$tag" >/dev/null; then
    echo "tag $tag already exists; nothing to do"
    continue
  fi
  git tag -a "$tag" -m "Kensai $prefix $version"
  git push origin "$tag"
  echo "pushed $tag"
done
