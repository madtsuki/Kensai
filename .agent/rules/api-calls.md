---
description: API calls must go through ApiService
globs: "game/**/*.ts"
alwaysApply: false
paths:
  - "game/**/*.ts"
---

# API Calls

- All API calls go through `game/services/ApiService.ts`
- No raw `fetch` in scenes or other game code
- Use `ApiService.startRun()`, `completeRun()`, `getProfile()`, `purchaseUnlock()`, `getLeaderboard()`
- The server owns seeds, souls and unlocks; the client mirrors them in `MetaState`
