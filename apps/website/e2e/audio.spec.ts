import { expect, test } from "@playwright/test";

test("music loads on demand: the menu track at boot, a floor's track when the run needs it", async ({ page }) => {
  const musicRequests: string[] = [];
  page.on("request", (request) => {
    const url = decodeURIComponent(request.url());
    if (url.includes("/assets/Audio/Musics/")) musicRequests.push(url.slice(url.lastIndexOf("/") + 1));
  });
  await page.goto("/kensai/game?mute=1");
  await page.getByRole("button", { name: "Reject all" }).click();
  await page.waitForFunction(() => window.__TEST__?.ready === true, undefined, { timeout: 60_000 });
  // The boss track is never part of the boot download.
  expect(musicRequests).toContain("1 - Adventure Begin.ogg");
  expect(musicRequests).not.toContain("28 - Tension.ogg");

  await page.evaluate(() => window.__TEST__?.startRunWithSeed("MUSICSEED"));
  await page.waitForFunction(() => window.__TEST__?.getPlayingMusic().some((key) => key !== "music-menu") === true, undefined, { timeout: 30_000 });
  const playing = await page.evaluate(() => window.__TEST__?.getPlayingMusic() ?? []);
  expect(playing).toHaveLength(1);
});
