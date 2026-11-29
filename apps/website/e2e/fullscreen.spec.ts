import { expect, test, type Page } from "@playwright/test";

/** Page coordinates of a point in game units (the canvas is 1280×800 scaled to fit). */
async function gamePoint(page: Page, x: number, y: number): Promise<{ readonly x: number; readonly y: number }> {
  const box = await page.locator("canvas").boundingBox();
  if (box === null) throw new Error("No canvas");
  return { x: box.x + (x * box.width) / 1280, y: box.y + (y * box.height) / 800 };
}

test("the corner button on the main menu toggles fullscreen", async ({ page }) => {
  await page.goto("/kensai/game?mute=1");
  await page.getByRole("button", { name: "Reject all" }).click();
  await page.waitForFunction(() => window.__TEST__?.ready === true, undefined, { timeout: 60_000 });
  // FULLSCREEN_BUTTON_STYLE: 30 game units in from the top-right corner.
  const button = await gamePoint(page, 1280 - 30, 30);
  await page.mouse.click(button.x, button.y);
  await page.waitForFunction(() => document.fullscreenElement !== null, undefined, { timeout: 5_000 });
  const again = await gamePoint(page, 1280 - 30, 30);
  await page.mouse.click(again.x, again.y);
  await page.waitForFunction(() => document.fullscreenElement === null, undefined, { timeout: 5_000 });
});

test("the manifest lets phones install the game fullscreen", async ({ request }) => {
  const response = await request.get("/manifest.webmanifest");
  expect(response.ok()).toBe(true);
  const manifest: unknown = await response.json();
  expect(manifest).toMatchObject({ start_url: "/kensai/game", display: "fullscreen", orientation: "landscape" });
});
