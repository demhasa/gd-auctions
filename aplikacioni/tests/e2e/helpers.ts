import { type Browser, type Page, expect } from "@playwright/test";

export async function demoLogin(page: Page, role: "seller" | "buyer" | "buyer2") {
  await page.goto("/demo", { waitUntil: "networkidle" });
  await page.locator(`form:has(input[name="role"][value="${role}"]) button[type="submit"]`).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/demo"));
}

export async function newSession(browser: Browser, role: "seller" | "buyer" | "buyer2") {
  const context = await browser.newContext();
  const page = await context.newPage();
  await demoLogin(page, role);
  return { context, page };
}

export async function expectToast(page: Page, text: RegExp | string) {
  await expect(page.getByRole("status").filter({ hasText: text }).first()).toBeVisible();
}
