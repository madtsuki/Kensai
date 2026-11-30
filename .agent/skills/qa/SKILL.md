---
name: qa
description: Start Kensai in a browser and play-test it with all audio muted. Use when asked to QA, play-test, smoke-test, verify a gameplay/UI change in the running game, screenshot the game, or drive /kensai/game in a browser (built-in browser pane, Chrome, or Playwright).
---

# Kensai QA (muted)

Every QA session runs the game **with 0 audio**. Never let the game play sound while you drive it.

## 1. Start the dev server

- Claude Code desktop: `preview_start` with `{ name: "kensai-dev" }` (`.claude/launch.json`).
- Elsewhere: `pnpm dev` from the repo root (http://localhost:3000).

Debug tools and `window.__TEST__` exist only in `pnpm dev` and e2e builds (`NEXT_PUBLIC_E2E=1`), never in production.

## 2. Open the game muted

Always open the game page with `?mute=1`:

```
http://localhost:3000/kensai/game?mute=1
```

`?mute=1` sets `game.sound.mute = true` when the game boots, before any scene plays music. It does not change saved settings.

Then confirm, once `window.__TEST__.ready` is true:

```js
window.__TEST__.isMuted() // must be true
```

If it is false (another URL, a reload without the param, a page that changed the query), mute right away:

```js
window.__TEST__.setMuted(true)
```

Belt and braces for a fresh browser profile: also store zero volumes, so a reload without the param stays silent. Do this before the game loads, or reload afterwards:

```js
const key = "kensai-settings";
const saved = JSON.parse(localStorage.getItem(key) ?? "{}");
localStorage.setItem(key, JSON.stringify({ ...saved, musicVolume: 0, sfxVolume: 0 }));
```

Server settings sync (`loadSettingsFromApi`) can overwrite these on page load, which is why `?mute=1` / `setMuted(true)` is the rule and localStorage is only a fallback.

## 3. Drive the game

Use `window.__TEST__` instead of clicking pixels where you can (full list in `.agent/AGENT.md` section 8.1):

- `startRunWithSeed("qa-seed")` for a reproducible offline run (never submitted).
- `getActiveSceneKeys()`, `getFloorPlan()`, `teleportToRoom(id)`, `killAllEnemies()`, `continueFloor()`.
- `debug.setGodMode(true)`, `debug.spawn(id)`, `debug.grantTalentPoints(n)`, `debug.spendTalent(nodeId, choiceId?)`, `debug.jumpToFloor(n)`.
- `getSceneTexts(sceneKey)` and `debugState()` to read UI and stuck-state flags.

Read state with `read_page` / `get_page_text` / JS first; take screenshots for visual changes.

## 4. Report

- Check the browser console and dev-server logs for errors.
- Share a screenshot for anything visual.
- Say what you could not check (audio itself is never checked in QA; it is muted on purpose).

## Playwright

Navigate tests to `/kensai/game?mute=1` (or call `window.__TEST__.setMuted(true)` after `ready`) when running headed. Headless runs are silent anyway.
