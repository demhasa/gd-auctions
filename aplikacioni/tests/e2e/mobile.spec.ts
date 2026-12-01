import { test, expect } from "@playwright/test";
import { demoLogin } from "./helpers";

test.describe("PWA & mobile", () => {
  test("manifest and icons are valid", async ({ request }) => {
    const m = await (await request.get("/manifest.webmanifest")).json();
    expect(m.display).toBe("standalone");
    expect(m.icons.some((i: { sizes: string; purpose?: string }) => i.sizes === "512x512" && i.purpose === "maskable")).toBe(true);
    for (const icon of m.icons) expect((await request.get(icon.src)).status()).toBe(200);
  });

  test("installed iOS app keeps the header clear of the status bar and notch", async ({ page }) => {
    await demoLogin(page, "buyer");
    await page.goto("/marketplace");
    // "black-translucent" drew the page underneath the status bar and hid the logo and bell.
    await expect(page.locator('meta[name="apple-mobile-web-app-status-bar-style"]')).toHaveAttribute("content", "default");
    const header = page.locator("header").first();
    await expect(header).toHaveClass(/\bsafe-top\b/);
    expect(await header.evaluate((el) => getComputedStyle(el).paddingTop)).toMatch(/^\d+(\.\d+)?px$/);
    await expect(header.getByRole("link", { name: /GD Auctions/ })).toBeInViewport();
    await expect(header.getByRole("link", { name: "Notifications" })).toBeInViewport();
  });

  test("first service-worker install does not reload the page", async ({ page }) => {
    await page.goto("/marketplace");
    await page.evaluate(() => ((window as unknown as { __noReload: boolean }).__noReload = true));
    // Wait until the new worker controls the page (this fires controllerchange).
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 30_000 });
    await page.waitForTimeout(1000);
    expect(await page.evaluate(() => (window as unknown as { __noReload?: boolean }).__noReload)).toBe(true);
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
    // A live auction (the newest listing may be an upcoming auction or a fixed-price machine without a bid form).
    await page.goto("/marketplace?saleType=AUCTION&sort=ending");
    const link = await page.locator('article:has-text("Live") a[href^="/machines/"]').first().getAttribute("href");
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
