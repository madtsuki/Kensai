import { expect, test } from "@playwright/test";

test("landing page renders", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Kensai" }).first()).toBeVisible();
});

test("sign-in page renders", async ({ page }) => {
  await page.goto("/sign-in");
  await expect(page.locator("input[type=email], input[name=email]").first()).toBeVisible();
});

test("protected API returns JSON 401 instead of redirecting", async ({ request }) => {
  const response = await request.post("/api/sessions", { maxRedirects: 0 });
  expect(response.status()).toBe(401);
  expect(await response.json()).toEqual({ error: "Unauthorized" });
});

test("health reports database status as JSON", async ({ request }) => {
  const response = await request.get("/api/health");
  const body: unknown = await response.json();
  expect(body).toHaveProperty("db");
});
