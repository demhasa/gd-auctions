import path from "node:path";
import { test, expect } from "@playwright/test";
import { config } from "dotenv";
import { neon } from "@neondatabase/serverless";
import { newSession } from "./helpers";

config({ path: ".env.local", quiet: true });

/**
 * The central demonstration workflow from the project brief:
 * seller uploads a machine → adds photo & inspection → publishes an auction → buyer discovers and
 * compares it → bids → a second buyer competes → notifications → auction closes → seller accepts →
 * contact details shared for the purchase agreement.
 */
test("complete auction workflow", async ({ browser }) => {
  const title = `E2E Liebherr R 926 Test ${Date.now()}`;
  const seller = await newSession(browser, "seller");
  const s = seller.page;

  // 1. Create the listing.
  await s.goto("/seller/listings/new");
  await s.fill('input[name="title"]', title);
  await s.fill('input[name="manufacturer"]', "Liebherr");
  await s.fill('input[name="model"]', "R 926");
  await s.fill('input[name="year"]', "2018");
  await s.fill('input[name="operatingHours"]', "7200");
  await s.fill('input[name="locationCity"]', "Augsburg");
  await s.fill('textarea[name="description"]', "End-to-end test machine.");
  await s.getByRole("button", { name: /Create draft/ }).click();
  await s.waitForURL(/\/edit\?step=specs/);
  const listingId = s.url().split("/seller/listings/")[1].split("/")[0];

  // 2. Specifications.
  await s.fill('input[name="attr:operating_weight_kg"]', "27500");
  await s.fill('input[name="attr:engine_power_kw"]', "150");
  await s.getByRole("button", { name: "Save", exact: true }).click();
  await expect(s.getByText("Saved").first()).toBeVisible();

  // 3. Photo upload (client resizes, XHR with progress).
  await s.goto(`/seller/listings/${listingId}/edit?step=photos`);
  await s.setInputFiles('input[type="file"]', path.resolve("public/images/machines/liebherr-r936-3.jpg"));
  await expect(s.getByText("Main image")).toBeVisible({ timeout: 60_000 });

  // 4. Seller self-assessment inspection.
  await s.goto(`/seller/listings/${listingId}/edit?step=inspection`);
  await s.selectOption('select[name="rating:ENGINE"]', "GOOD");
  await s.selectOption('select[name="rating:HYDRAULICS"]', "FAIR");
  await s.fill('textarea[name="summary"]', "Seller check before the auction.");
  await s.getByRole("button", { name: "Save", exact: true }).click();
  await expect(s.getByText("Saved").first()).toBeVisible();

  // 5. Auction settings and publish.
  await s.goto(`/seller/listings/${listingId}/edit?step=sale`);
  await s.check('input[name="saleType"][value="AUCTION"]');
  await s.fill('input[name="startingPrice"]', "30000");
  await s.fill('input[name="minIncrement"]', "500");
  await s.fill('input[name="reservePrice"]', "31000");
  await s.selectOption('select[name="durationDays"]', "1");
  await s.getByRole("button", { name: "Save", exact: true }).click();
  await expect(s.getByText("Saved").first()).toBeVisible();
  await s.reload();
  await s.getByRole("button", { name: "Publish listing" }).click();
  await expect(s.getByText("Your listing is live.")).toBeVisible();

  // 6. Buyer (G&D) discovers it in the marketplace and adds it to the comparison.
  const buyer = await newSession(browser, "buyer");
  const b = buyer.page;
  await b.goto(`/marketplace?q=${encodeURIComponent("R 926 Test")}`);
  await expect(b.getByRole("heading", { name: title })).toBeVisible();
  await b.locator("article", { hasText: title }).getByRole("button", { name: "Compare" }).click();
  await expect(b.getByText(/machines selected/)).toBeVisible();
  await b.goto(`/machines/${listingId}`);
  await expect(b.getByText("Seller-provided information")).toBeVisible();

  // 7. Buyer bids €30,000 (server-confirmed).
  await b.fill("#bid-amount", "30000");
  await b.getByRole("button", { name: "Place bid" }).click();
  await expect(b.getByText(/was confirmed by the server/)).toBeVisible();
  await expect(b.getByText("You are the highest bidder")).toBeVisible();

  // 8. Second buyer competes; too-low bid is rejected first.
  const buyer2 = await newSession(browser, "buyer2");
  const b2 = buyer2.page;
  await b2.goto(`/machines/${listingId}`);
  await b2.fill("#bid-amount", "30100");
  await b2.getByRole("button", { name: "Place bid" }).click();
  await expect(b2.getByText(/too low/)).toBeVisible();
  await b2.fill("#bid-amount", "31000");
  await b2.getByRole("button", { name: "Place bid" }).click();
  await expect(b2.getByText(/was confirmed by the server/)).toBeVisible();

  // 9. First buyer sees the outbid state without reloading (polling) and gets a notification.
  await expect(b.getByText("You have been outbid")).toBeVisible({ timeout: 20_000 });
  await b.goto("/notifications");
  await expect(b.getByText("You have been outbid").first()).toBeVisible();

  // 10. Seller sees bids with company names.
  await s.goto(`/seller/listings/${listingId}`);
  await expect(s.getByRole("cell", { name: /Huber Tiefbau/ })).toBeVisible();

  // 11. The auction ends; the scheduled job closes it (simulated: end time moved into the past).
  const sql = neon(process.env.DATABASE_URL!);
  await sql`update auctions set ends_at = now() - interval '1 second', anti_snipe_enabled = false where machinery_id = ${listingId} and status = 'ACTIVE'`;
  const cron = await s.request.get("/api/cron/close-auctions", { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } });
  expect(cron.status()).toBe(200);
  expect((await cron.json()).closed).toBeGreaterThanOrEqual(1);

  // 12. Seller reviews the result and accepts → machine reserved, contact shared.
  await s.reload();
  await expect(s.getByText("Reserve met")).toBeVisible();
  s.once("dialog", (d) => d.accept());
  await s.getByRole("button", { name: "Accept highest bid" }).click();
  await expect(s.getByText("Sale in progress")).toBeVisible();

  await b2.goto("/notifications");
  await expect(b2.getByText("The seller accepted your bid").first()).toBeVisible();
  await b2.goto("/messages");
  await b2.getByRole("link", { name: new RegExp(title.slice(0, 20)) }).first().click();
  await expect(b2.getByText("Direct contact:")).toBeVisible();

  // Clean up the test listing so the shared demo data stays tidy.
  await sql`alter table bids disable trigger bids_immutable`;
  try {
    await sql`delete from bids where auction_id in (select id from auctions where machinery_id = ${listingId})`;
    await sql`delete from transactions where machinery_id = ${listingId}`;
    await sql`delete from reservations where machinery_id = ${listingId}`;
    await sql`delete from auctions where machinery_id = ${listingId}`;
    await sql`delete from machinery where id = ${listingId}`;
  } finally {
    await sql`alter table bids enable trigger bids_immutable`;
  }
  await Promise.all([seller.context.close(), buyer.context.close(), buyer2.context.close()]);
});
