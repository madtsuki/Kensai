import { devices, expect, test, type Page } from "@playwright/test";

test.use({ ...devices["Pixel 7 landscape"] });

async function startSeededRun(page: Page): Promise<void> {
  await page.goto("/kensai/game");
  await page.getByRole("button", { name: "Reject all" }).click();
  await page.waitForFunction(() => window.__TEST__?.ready === true, undefined, { timeout: 60_000 });
  await page.evaluate(() => window.__TEST__?.startRunWithSeed("MOBILESEED"));
  await page.waitForFunction(() => window.__TEST__?.getActiveSceneKeys().includes("UIScene") === true, undefined, { timeout: 30_000 });
}

test("phone in landscape: touch controls move the player and open the pause menu", async ({ page }) => {
  const screenshotPath = process.env.E2E_SCREENSHOT_DIR;
  await startSeededRun(page);
  expect(await page.evaluate(() => window.__TEST__?.isTouchControlsActive())).toBe(true);
  if (screenshotPath) await page.screenshot({ path: `${screenshotPath}/mobile-landscape.png` });

  // Drag the floating joystick to the right with real touch events.
  const viewport = page.viewportSize();
  if (viewport === null) throw new Error("No viewport");
  const start = { x: Math.round(viewport.width * 0.2), y: Math.round(viewport.height * 0.6) };
  const before = await page.evaluate(() => window.__TEST__?.getPlayerPosition());
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ ...start, id: 1 }] });
  for (let step = 1; step <= 6; step += 1) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: start.x + step * 12, y: start.y, id: 1 }] });
    await page.waitForTimeout(30);
  }
  await page.waitForTimeout(600);
  if (screenshotPath) await page.screenshot({ path: `${screenshotPath}/mobile-joystick.png` });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  const after = await page.evaluate(() => window.__TEST__?.getPlayerPosition());
  expect(after?.x ?? 0).toBeGreaterThan((before?.x ?? 0) + 20);

  const pause = await page.evaluate(() => window.__TEST__?.getTouchButtonPosition("pause"));
  if (pause === null || pause === undefined) throw new Error("No pause button");
  await page.touchscreen.tap(pause.x, pause.y);
  await page.waitForFunction(() => window.__TEST__?.debugState()?.paused === true, undefined, { timeout: 5_000 });
});

test("touch buttons still work after the screen resizes", async ({ page }) => {
  await startSeededRun(page);
  // Rotation, browser bars and fullscreen all resize the game; the buttons must keep their hit areas.
  const viewport = page.viewportSize();
  if (viewport === null) throw new Error("No viewport");
  await page.setViewportSize({ width: viewport.width - 40, height: viewport.height - 20 });
  await page.waitForTimeout(500);
  const pause = await page.evaluate(() => window.__TEST__?.getTouchButtonPosition("pause"));
  if (pause === null || pause === undefined) throw new Error("No pause button");
  await page.touchscreen.tap(pause.x, pause.y);
  await page.waitForFunction(() => window.__TEST__?.debugState()?.paused === true, undefined, { timeout: 5_000 });
});

test("phone in landscape: the game gets the whole height", async ({ page }) => {
  await page.goto("/kensai/game");
  await page.getByRole("button", { name: "Reject all" }).click();
  await page.waitForFunction(() => window.__TEST__?.ready === true, undefined, { timeout: 60_000 });
  // The site bar is hidden over the game, so the canvas spans the viewport's short side.
  await expect(page.locator(".kensai-bar")).toBeHidden();
  const canvasHeight = await page.evaluate(() => document.querySelector("canvas")?.getBoundingClientRect().height ?? 0);
  expect(canvasHeight).toBeGreaterThanOrEqual((page.viewportSize()?.height ?? 0) - 1);
});

test("phone in portrait asks to rotate", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/kensai/game");
  await expect(page.getByText("Rotate your device")).toBeVisible();
});
