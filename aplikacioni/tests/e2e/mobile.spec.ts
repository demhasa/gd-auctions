import { test, expect } from "@playwright/test";
import { demoLogin } from "./helpers";

test.describe("PWA & mobile", () => {
  test("manifest and icons are valid", async ({ request }) => {
    const m = await (await request.get("/manifest.webmanifest")).json();
    expect(m.display).toBe("standalone");
    expect(m.icons.some((i: { sizes: string; purpose?: string }) => i.sizes === "512x512" && i.purpose === "maskable")).toBe(true);
    for (const icon of m.icons) expect((await request.get(icon.src)).status()).toBe(200);
  });

  test("bottom navigation is shown on phones", async ({ page }) => {
    await demoLogin(page, "buyer");
    await page.goto("/marketplace");
    const nav = page.getByRole("navigation", { name: "Main" });
    await expect(nav).toBeVisible();
    await nav.getByRole("link", { name: "My bids" }).click();
    await expect(page).toHaveURL(/\/buyer\/bids/);
    // No horizontal scrolling on a phone-sized viewport.
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });

  test("service worker registers, offline shows the fallback and bidding is disabled", async ({ page, context }) => {
    await demoLogin(page, "buyer");
    await page.goto("/marketplace");
    await page.waitForFunction(async () => !!(await navigator.serviceWorker.getRegistration()), null, { timeout: 30_000 });
    await page.evaluate(() => navigator.serviceWorker.ready);
    const link = await page.locator('article a[href^="/machines/"]').first().getAttribute("href");
    await page.goto(link!);
    await context.setOffline(true);
    await expect(page.getByText(/You are offline/).first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Place bid" })).toBeDisabled();
    // A navigation while offline shows the static offline page (no stale prices from cache).
    await page.goto("/marketplace").catch(() => undefined);
    await expect(page.getByRole("heading", { name: "You are offline" })).toBeVisible();
    await context.setOffline(false);
    await page.goto("/marketplace");
    await expect(page.getByRole("heading", { name: "Marketplace" })).toBeVisible();
  });
});
