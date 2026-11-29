# Kensai CI runner: the community runner image plus Playwright's Chromium
# system libraries, a start script that wipes the workspace before each job,
# and job hooks that keep a local git mirror. Same setup as Copia's runners
# (copia/ops/ci-runners), registered to this repository.
# @see https://github.com/myoung34/docker-github-actions-runner
FROM node:22-bookworm-slim AS node

FROM myoung34/github-runner:ubuntu-noble

# Jobs run without sudo (below), so `playwright install --with-deps` cannot
# apt-get the browser's libraries in CI. Install them here instead. Keep the
# version near @playwright/test in apps/website/package.json; the library list
# rarely changes between releases. The browser itself is downloaded by the
# job into /cache/ms-playwright (PLAYWRIGHT_BROWSERS_PATH in compose.yml).
ARG PLAYWRIGHT_VERSION=1.65.1
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -s ../lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx \
  && ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
  && npx -y "playwright@${PLAYWRIGHT_VERSION}" install-deps chromium \
  && rm -rf /var/lib/apt/lists/* /root/.npm

# Jobs run as `runner` (RUN_AS_ROOT=false in compose.yml) with no sudo, so a
# step cannot read ACCESS_TOKEN from the root entrypoint's environment
# (/proc/1/environ).
RUN gpasswd -d runner sudo && gpasswd -d runner docker

COPY start-runner.sh job-started.sh job-completed.sh /

ENTRYPOINT ["/bin/bash", "/start-runner.sh"]
