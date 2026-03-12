# Spike: End-to-End Testing with Phaser.js

**Date:** 2026-03-12  
**Status:** Research — No implementation yet  
**Related:** [code-structure-and-patterns.md](./code-structure-and-patterns.md)

---

## Executive Summary

This spike researches how to implement reliable end-to-end (E2E) testing for Phaser.js games. Phaser games render to a canvas, use real-time loops, and involve randomness and animations—all of which make traditional DOM-based E2E testing brittle. The research identifies three viable approaches (**Cypress**, **Playwright**, and **phase-2-e**), a set of best practices for deterministic testing, and a recommended path for the Kensai project.

---

## 1. Why E2E Testing for Phaser Is Hard

| Challenge | Impact |
|-----------|--------|
| **Canvas rendering** | No DOM elements to query; tests must interact via coordinates or pixel comparison |
| **Game loop** | Continuous `update()`; timing-dependent behavior causes flakiness |
| **Randomness** | RNG for spawns, damage, etc. produces non-deterministic outcomes |
| **Animations** | Sprite frames change every frame; screenshots vary without control |
| **Asset loading** | Async loading; arbitrary `setTimeout` delays are unreliable |
| **WebGL/Canvas** | Browser differences; headless vs headed can affect rendering |

---

## 2. Testing Frameworks & Tools

### 2.1 Cypress

**Pros:** Mature ecosystem, good DX, built-in snapshot plugins, image comparison via `cypress-plugin-snapshots` (pixelmatch-based).  
**Cons:** Single-threaded, slower than Playwright in some scenarios.

**Key use case:** Screenshot comparison of canvas regions against known baselines. Works well when combined with asset mocking and deterministic mode.

**Example:** [philscode’s Medium article](https://medium.com/@philscode/e2e-testing-a-video-game-a12c7061385f) demonstrates Cypress E2E testing against a Phaser game:

- Use `cy.intercept()` to mock spritesheets (e.g. replace player with solid-color mock to avoid animation flakiness)
- Compare **sections** of the canvas, not full screenshots
- Avoid arbitrary waits; poll for specific outcomes

```javascript
// Mock animated sprites to avoid flaky screenshots
cy.intercept("/assets/img/player.png", { fixture: "mock-player.png" });
```

**Plugin:** [cypress-plugin-snapshots](https://github.com/meinaart/cypress-plugin-snapshots) — `toMatchImageSnapshot()` for pixel-level comparison with configurable thresholds.

---

### 2.2 Playwright

**Pros:** Fast, multi-browser, built-in screenshot, keyboard/mouse/touch APIs, good for CI.  
**Cons:** Less Phaser-specific content than Cypress; more setup required.

**Key use case:** Driving input via mouse/keyboard/touch and interacting with the canvas like a real user. Recommended for game testing when you need “real browser” confidence.

**Playwright patterns for games:**

- **Mouse:** Use `click()` with `position: { x, y }` for canvas coordinates
- **Keyboard:** `page.keyboard.press('ArrowDown')`, `page.keyboard.down('Shift')`, etc.
- **Test seam:** Expose a small `window.__TEST__` API for read-only state and commands

```javascript
// Click at specific canvas coordinates
await page.locator('canvas').click({
  button: 'left',
  position: { x: 100, y: 200 },
});
```

---

### 2.3 phase-2-e (Nightwatch + Selenium)

**Pros:** Purpose-built for Phaser E2E; backed by Nightwatch and Selenium.  
**Cons:** GitHub repo shows ~21 stars, 0 forks; Selenium stack is heavier than Cypress/Playwright; may be less maintained.

**Source:** [hayesmaker/phase-2-e](https://github.com/hayesmaker/phase-2-e)

**Recommendation:** Evaluate only if Cypress/Playwright do not meet needs; otherwise prefer Cypress or Playwright for better ecosystem support.

---

## 3. Best Practices for Deterministic E2E Tests

### 3.1 Ready Signals

Instead of `setTimeout` or arbitrary delays:

- Wait on a **DOM marker** (e.g. `[data-testid="game-ready"]`)
- Wait on a **window flag** (e.g. `window.__TEST__.ready`)
- Wait on **game events** (e.g. “scene ready”, “assets loaded”, “first frame rendered”)

```javascript
// Cypress: wait for game ready
cy.window().its('__TEST__.ready').should('be.true');

// Playwright: wait for readiness
await page.waitForFunction(() => window.__TEST__?.ready === true);
```

### 3.2 Test Seam (window.__TEST__)

Expose a small, stable API on `window` for tests:

- **Read-only state:** `score`, `currentScene`, `playerPosition`, etc.
- **Commands:** `startGame()`, `simulateInput()`, `resetGame()`
- **Determinism controls:** `seedRNG(42)`, `freezeTime()`, `disableAnimations()`

This avoids brittle DOM queries and lets tests assert on game state directly.

### 3.3 Determinism Controls

| Control | Purpose |
|---------|---------|
| **Seed RNG** | Reproducible spawns, damage, randomness |
| **Freeze time** | Stable timers, `Date.now` |
| **Lock viewport** | Fixed viewport, device scale factor |
| **Disable animations** | Or mock sprites with solid colors |
| **Mock network** | Deterministic API responses |

### 3.4 Screenshot & Visual Testing

- **Targeted screenshots:** Compare specific canvas regions, not full page
- **Mock animated sprites:** Replace player/enemies with solid-color or transparent fixtures
- **Lock environment:** Same viewport, DPR, fonts for every run
- **Threshold:** Use configurable pixel/percent tolerance for flaky pixels

### 3.5 Unit vs E2E

- **Unit tests** (Jest/Vitest): Pure logic, utilities, math, config—no Phaser runtime
- **E2E tests:** Critical user flows (start game, play, score, game over)
- **Avoid:** Testing Phaser engine internals; focus on your own code and contracts

---

## 4. Recommended Approach for Kensai

### 4.1 Suggested Stack

| Layer | Tool | Purpose |
|-------|------|---------|
| **Unit** | Vitest or Jest | `game/config/*`, `game/state/*`, utility functions |
| **E2E** | Playwright | Critical flows (start game, play round, score, game over) |
| **Visual** | Playwright screenshots or Cypress + cypress-plugin-snapshots | Optional; only after determinism is in place |

**Recommendation:** Playwright for E2E—better fit for Next.js + Phaser, strong CI support, and good keyboard/mouse APIs for canvas games.

### 4.2 Implementation Phases

| Phase | Scope | Effort |
|-------|-------|--------|
| **1** | Add `window.__TEST__` seam: `ready`, `getScore`, `getScene` | Small |
| **2** | Determinism: seed RNG, optional `freezeTime` for tests | Small |
| **3** | Playwright setup: config, smoke test (page loads → game ready) | Small |
| **4** | E2E smoke: start game → play one round → score updates | Medium |
| **5** | Optional: screenshot assertions for critical UI | Medium |

### 4.3 Test Seam Sketch for Kensai

```typescript
// game/test/TestSeam.ts (only in dev/test builds)
declare global {
  interface Window {
    __TEST__?: {
      ready: boolean;
      getScore: () => number;
      getScene: () => string;
      startGame?: () => void;
    };
  }
}

// In BootScene or MainScene after game is ready:
if (typeof window !== 'undefined' && process.env.NODE_ENV !== 'production') {
  window.__TEST__ = {
    ready: true,
    getScore: () => GameState.get().getScore(),
    getScene: () => this.scene.scene.key,
    // ... other read-only state
  };
}
```

### 4.4 Example Playwright Smoke Test

```typescript
// e2e/game.spec.ts
import { test, expect } from '@playwright/test';

test('game loads and becomes ready', async ({ page }) => {
  await page.goto('/kensai/game');
  await page.waitForFunction(() => window.__TEST__?.ready === true, { timeout: 10000 });
  expect(await page.evaluate(() => window.__TEST__?.getScore())).toBe(0);
});

test('player can move and score', async ({ page }) => {
  await page.goto('/kensai/game');
  await page.waitForFunction(() => window.__TEST__?.ready === true, { timeout: 10000 });
  // Simulate keyboard input
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(500); // or wait for ready signal after action
  const score = await page.evaluate(() => window.__TEST__?.getScore());
  expect(score).toBeGreaterThanOrEqual(0);
});
```

---

## 5. Anti-Patterns to Avoid

| Anti-Pattern | Better Alternative |
|--------------|--------------------|
| `setTimeout` / `waitForTimeout` for readiness | Wait on `window.__TEST__.ready` or DOM marker |
| Full-page screenshot comparison | Targeted canvas regions or state assertions |
| Uncontrolled RNG | Seed RNG in test setup |
| Testing Phaser internals | Test your game logic and user-visible outcomes |
| Many snapshots | Few critical screens; prefer state assertions |
| Retries as primary strategy | Fix determinism; use retries only as guardrail |

---

## 6. Summary

| Area | Recommendation |
|------|-----------------|
| **E2E framework** | Playwright (or Cypress if preferred) |
| **Unit tests** | Vitest/Jest for pure logic |
| **Test seam** | `window.__TEST__` for readiness + state |
| **Determinism** | Seed RNG, freeze time, mock assets |
| **Screenshots** | Targeted regions; optional; after determinism |
| **Phaser-specific** | phase-2-e exists but Cypress/Playwright are more mature |

**Next step:** Implement Phase 1 (test seam) and Phase 2 (determinism) in the game code, then add Playwright and a single smoke test. Expand from there based on critical user flows.

---

## References

- [E2E Testing a Video Game (philscode, Medium)](https://medium.com/@philscode/e2e-testing-a-video-game-a12c7061385f) — Cypress + Phaser, screenshot comparison, asset mocking
- [E2E Testing with Phaser & Cypress (Phaser Discourse)](https://phaser.discourse.group/t/e2e-testing-with-phaser-cypress/11803)
- [automating-tests-for-a-phaser-game (Phaser Discourse)](https://phaser.discourse.group/t/automating-tests-for-a-phaser-game/10424)
- [phase-2-e (GitHub)](https://github.com/hayesmaker/phase-2-e) — Nightwatch + Selenium for Phaser
- [cypress-plugin-snapshots](https://github.com/meinaart/cypress-plugin-snapshots) — Snapshot testing for Cypress
- [Playwright Keyboard API](https://playwright.dev/docs/api/class-keyboard)
- [Playbooks frontend-testing skill](https://playbooks.com/skills/chongdashu/phaserjs-tinyswords/frontend-testing) — Canvas/WebGL games, deterministic input, test seams
