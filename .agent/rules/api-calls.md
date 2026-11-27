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
- Use `ApiService.createSession()`, `ApiService.submitScore()`, `ApiService.getLeaderboard()`
