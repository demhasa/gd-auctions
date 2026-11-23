/**
 * Captures screenshots of pages for review and documentation.
 *   node scripts/screenshot.mjs <outDir> <role|anon> <width> <path> [path...]
 * role: anon | seller | buyer | buyer2 (uses the demo login page)
 */
import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const [outDir, role = "anon", width = "1440", ...paths] = process.argv.slice(2);
const base = process.env.BASE_URL ?? "http://localhost:3000";
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();
const mobile = Number(width) < 600;
const context = await browser.newContext({
  viewport: { width: Number(width), height: mobile ? 844 : 900 },
  deviceScaleFactor: mobile ? 2 : 1,
  isMobile: mobile,
  hasTouch: mobile,
  locale: "en-GB",
});
const page = await context.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
page.on("console", (m) => m.type() === "error" && console.log("CONSOLE", m.text()));

if (role !== "anon") {
  await page.goto(`${base}/demo`, { waitUntil: "networkidle" });
  await page.locator(`form:has(input[name="role"][value="${role}"]) button[type="submit"]`).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/demo"), { timeout: 30000 });
}

for (const p of paths) {
  const res = await page.goto(`${base}${p}`, { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(400);
  const name = `${role}-${width}-${p.replace(/[^\w]+/g, "_").replace(/^_|_$/g, "") || "home"}.png`;
  await page.screenshot({ path: path.join(outDir, name), fullPage: process.env.FULL !== "0" });
  console.log(res?.status(), p, "→", name);
}
await browser.close();
