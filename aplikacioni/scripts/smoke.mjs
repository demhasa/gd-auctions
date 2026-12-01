/**
 * Visits every route as a given role and reports HTTP status, redirects and browser errors.
 *   BASE_URL=http://localhost:3000 node scripts/smoke.mjs
 */
import { chromium } from "@playwright/test";

const base = process.env.BASE_URL ?? "http://localhost:3000";
const machine = process.env.MACHINE_ID;

const routes = {
  anon: ["/", "/marketplace", "/marketplace?saleType=AUCTION&sort=ending&view=list", "/demo", "/login", "/register", "/help", "/legal/imprint", "/legal/privacy", "/legal/terms", "/legal/auction-rules", "/compare", "/companies/muster-maschinenhandel", "/offline.html", "/manifest.webmanifest", "/seller"],
  buyer: ["/buyer", "/buyer/bids", "/buyer/watchlist", "/buyer/favorites", "/buyer/purchases", "/saved-searches", "/messages", "/notifications", "/company", "/verification", "/settings", "/account", "/seller", "/admin"],
  seller: ["/seller", "/seller/listings", "/seller/listings/new", "/seller/requests", "/seller/sales", "/messages", "/notifications", "/company", "/verification", "/buyer"],
};

const browser = await chromium.launch();
let failures = 0;
for (const [role, paths] of Object.entries(routes)) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  if (role !== "anon") {
    await page.goto(`${base}/demo`, { waitUntil: "networkidle" });
    await page.locator(`form:has(input[name="role"][value="${role}"]) button[type="submit"]`).click();
    await page.waitForURL((u) => !u.pathname.startsWith("/demo"));
  }
  const extra = [];
  if (machine) extra.push(`/machines/${machine}`, `/machines/${machine}/bids`, `/machines/${machine}/inspection`);
  if (role === "seller") {
    await page.goto(`${base}/seller/listings`);
    const href = await page.locator('a[href^="/seller/listings/"][href$="/edit"]').first().getAttribute("href");
    if (href) {
      extra.push(href.replace("/edit", ""));
      for (const step of ["basics", "specs", "photos", "documents", "inspection", "sale"]) extra.push(`${href}?step=${step}`);
    }
  }
  if (role === "buyer") {
    await page.goto(`${base}/messages`);
    const conv = await page.locator('a[href^="/messages/"]').first().getAttribute("href").catch(() => null);
    if (conv) extra.push(conv);
    await page.goto(`${base}/marketplace`);
    const ids = await page.locator('article a[href^="/machines/"]').evaluateAll((as) => as.slice(0, 3).map((a) => a.getAttribute("href").split("/")[2]));
    extra.push(`/compare?ids=${ids.join(",")}`);
  }
  for (const p of [...paths, ...extra]) {
    errors.length = 0;
    const res = await page.goto(`${base}${p}`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(250);
    const status = res?.status() ?? 0;
    const final = new URL(page.url()).pathname;
    const bad = status >= 400 || errors.length > 0;
    if (bad) failures++;
    console.log(`${bad ? "FAIL" : " ok "} [${role}] ${status} ${p}${final !== p.split("?")[0] ? ` → ${final}` : ""}${errors.length ? `  ERR: ${errors.join(" | ").slice(0, 200)}` : ""}`);
  }
  await ctx.close();
}
await browser.close();
console.log(failures ? `\n${failures} failure(s)` : "\nAll routes OK");
process.exit(failures ? 1 : 0);
