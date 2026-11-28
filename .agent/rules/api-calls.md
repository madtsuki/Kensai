---
description: API calls must go through ApiService
globs: "packages/game/**/*.ts"
alwaysApply: false
paths:
  - "packages/game/**/*.ts"
---

# API Calls

- Scenes use `getPlatform()` (packages/game/platform); adapters use `packages/game/services/ApiService.ts` for HTTP
- No raw `fetch` in scenes or other game code
- Use `ApiService.startRun()`, `completeRun()`, `getProfile()`, `purchaseUnlock()`, `getLeaderboard()`
- The server owns seeds, souls and unlocks; the client mirrors them in `MetaState`
