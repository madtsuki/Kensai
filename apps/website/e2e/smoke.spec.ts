import { expect, test } from "@playwright/test";

test("landing page renders", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Kensai" }).first()).toBeVisible();
});

test("sign-in page offers madtsuki only", async ({ page }) => {
  await page.goto("/sign-in");
  await expect(page.getByText("Sign in to Kensai")).toBeVisible();
  // No email or password form; without MADTSUKI_* set the page says sign-in is unavailable.
  await expect(page.locator("input[type=email], input[type=password]")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /madtsuki/i }).or(page.getByText("Sign-in is not available right now"))).toBeVisible();
});

test("sign-up and the removed account pages send players to sign-in or 404", async ({ page, request }) => {
  await page.goto("/sign-up");
  await expect(page).toHaveURL(/\/sign-in$/);
  for (const path of ["/forgot-password", "/reset-password", "/verify-email"]) {
    expect((await request.get(path)).status()).toBe(404);
  }
});

test("protected API returns JSON 401 instead of redirecting", async ({ request }) => {
  const response = await request.post("/api/runs", { maxRedirects: 0, data: { heroId: "NinjaDark" } });
  expect(response.status()).toBe(401);
  expect(await response.json()).toEqual({ error: "Unauthorized" });
});

test("CORS preflight allows bearer calls from a portal origin only", async ({ request }) => {
  const preflight = (origin: string) =>
    request.fetch("/api/runs", {
      method: "OPTIONS",
      headers: { Origin: origin, "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "authorization" },
    });
  const allowed = await preflight("https://games.crazygames.com");
  expect(allowed.status()).toBe(204);
  expect(allowed.headers()["access-control-allow-origin"]).toBe("https://games.crazygames.com");
  expect(allowed.headers()["access-control-allow-headers"]).toContain("Authorization");
  expect(allowed.headers()["access-control-expose-headers"]).toBe("set-auth-token");
  const other = await preflight("https://evil.example");
  expect(other.headers()["access-control-allow-origin"]).toBeUndefined();
});

test("health reports database status as JSON", async ({ request }) => {
  const response = await request.get("/api/health");
  const body: unknown = await response.json();
  expect(body).toHaveProperty("db");
});

test("the game boots for a visitor without an account", async ({ page }) => {
  await page.goto("/game");
  await page.waitForFunction(() => window.__TEST__?.ready === true, undefined, { timeout: 60_000 });
  expect(await page.evaluate(() => window.__TEST__?.getActiveSceneKeys())).toContain("MenuScene");
});

test("credits and privacy pages render", async ({ page }) => {
  await page.goto("/credits");
  await expect(page.getByRole("heading", { name: "Credits" })).toBeVisible();
  await page.goto("/privacy");
  await expect(page.getByRole("heading", { name: "Privacy" })).toBeVisible();
});

test("declining consent sends no analytics or ad requests", async ({ page }) => {
  const optionalRequests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/events")) optionalRequests.push(request.url());
  });
  await page.goto("/game");
  await page.getByRole("button", { name: "Reject all" }).click();
  await page.waitForFunction(() => window.__TEST__?.ready === true, undefined, { timeout: 60_000 });
  await page.evaluate(() => {
    window.__TEST__?.startRun();
    window.__TEST__?.flushAnalytics();
  });
  await page.waitForTimeout(2_000);
  expect(optionalRequests).toEqual([]);
  expect(await page.evaluate(() => localStorage.getItem("kensai-consent"))).toContain('"analytics":false');
});

test("terms page renders and legal links are on the landing page", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Terms" })).toBeVisible();
  await page.goto("/terms");
  await expect(page.getByRole("heading", { name: "Terms of service" })).toBeVisible();
});

test("fixed-seed run: boot, start, die, see the summary", async ({ page }) => {
  await page.goto("/game");
  await page.getByRole("button", { name: "Reject all" }).click();
  await page.waitForFunction(() => window.__TEST__?.ready === true, undefined, { timeout: 60_000 });

  await page.evaluate(() => window.__TEST__?.startRunWithSeed("E2ESEED01"));
  await page.waitForFunction(() => window.__TEST__?.getActiveSceneKeys().includes("DungeonScene") === true, undefined, {
    timeout: 30_000,
  });
  expect(await page.evaluate(() => window.__TEST__?.getSeed())).toBe("E2ESEED01");
  expect(await page.evaluate(() => window.__TEST__?.getFloor())).toBe(1);

  await page.evaluate(() => window.__TEST__?.debug.killPlayer());
  await page.waitForFunction(() => window.__TEST__?.getActiveSceneKeys().includes("GameOverScene") === true, undefined, {
    timeout: 30_000,
  });
  const summary = await page.evaluate(() => window.__TEST__?.getSceneTexts("GameOverScene") ?? []);
  expect(summary).toContain("GAME OVER");
  expect(summary).toContain("SCORE");
});
