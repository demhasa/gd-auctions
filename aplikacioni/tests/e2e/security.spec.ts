import { test, expect } from "@playwright/test";
import { config } from "dotenv";
import { neon } from "@neondatabase/serverless";
import { demoLogin } from "./helpers";

config({ path: ".env.local", quiet: true });
const sql = neon(process.env.DATABASE_URL!);

test.describe("security & access control", () => {
  test("private areas redirect anonymous visitors to sign-in", async ({ page }) => {
    for (const p of ["/seller", "/buyer", "/admin", "/messages", "/settings"]) {
      await page.goto(p);
      await expect(page).toHaveURL(/\/login\?next=/);
    }
  });

  test("roles cannot reach each other's areas by changing the URL", async ({ page }) => {
    await demoLogin(page, "buyer");
    await page.goto("/seller/listings/new");
    await expect(page).toHaveURL(/\/buyer$/);
    await page.goto("/admin");
    await expect(page).not.toHaveURL(/\/admin/);
  });

  test("a seller cannot manage another company's listing", async ({ page }) => {
    const [other] = await sql`select m.id from machinery m join companies c on c.id = m.seller_company_id where c.slug = 'nordbau-logistik' limit 1`;
    await demoLogin(page, "seller");
    const res = await page.goto(`/seller/listings/${other.id}`);
    expect(res?.status()).toBe(404);
    const edit = await page.goto(`/seller/listings/${other.id}/edit`);
    expect(edit?.status()).toBe(404);
    // Direct API upload to a foreign listing is refused too.
    const up = await page.request.post(`/api/listings/${other.id}/images`, {
      headers: { origin: new URL(page.url()).origin },
      multipart: { file: { name: "x.jpg", mimeType: "image/jpeg", buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0, ...new Array(20).fill(0)]) } },
    });
    expect(up.status()).toBe(403);
  });

  test("bidding API: authentication, CSRF origin check and server-side validation", async ({ page, request, baseURL }) => {
    const [a] = await sql`select id from auctions where status = 'ACTIVE' and starts_at < now() order by ends_at desc limit 1`;
    const anon = await request.post(`/api/auctions/${a.id}/bids`, { data: { amount: "999999", idempotencyKey: "abcdefgh1234" }, headers: { origin: new URL(baseURL!).origin } });
    expect(anon.status()).toBe(401);
    await demoLogin(page, "buyer");
    const noOrigin = await page.request.post(`/api/auctions/${a.id}/bids`, { data: { amount: "999999", idempotencyKey: "abcdefgh1234" }, headers: { origin: "https://evil.example" } });
    expect(noOrigin.status()).toBe(403);
    const low = await page.request.post(`/api/auctions/${a.id}/bids`, { data: { amount: "1", idempotencyKey: `low-${Date.now()}` }, headers: { origin: new URL(page.url()).origin } });
    expect(low.status()).toBe(422);
    expect((await low.json()).code).toBe("TOO_LOW");
  });

  test("seller accounts cannot bid through the API", async ({ page }) => {
    const [a] = await sql`select a.id from auctions a join companies c on c.id = a.seller_company_id where a.status = 'ACTIVE' and c.slug = 'muster-maschinenhandel' and a.starts_at < now() limit 1`;
    await demoLogin(page, "seller");
    const r = await page.request.post(`/api/auctions/${a.id}/bids`, { data: { amount: "9999999", idempotencyKey: `self-${Date.now()}` }, headers: { origin: new URL(page.url()).origin } });
    expect((await r.json()).code).toBe("SELF_BID");
  });

  test("private documents are not downloadable by other companies", async ({ page, request }) => {
    const [priv] = await sql`select file_id from machinery_documents where visibility = 'PRIVATE' limit 1`;
    const [verified] = await sql`select file_id from machinery_documents where visibility = 'VERIFIED_COMPANIES' limit 1`;
    expect((await request.get(`/api/files/${priv.file_id}`)).status()).toBe(401);
    expect((await request.get(`/api/files/${verified.file_id}`)).status()).toBe(401);
    await demoLogin(page, "buyer");
    expect((await page.request.get(`/api/files/${priv.file_id}`)).status()).toBe(403);
    expect((await page.request.get(`/api/files/${verified.file_id}`)).status()).toBe(200);
  });

  test("the cron endpoint requires the secret", async ({ request }) => {
    expect((await request.get("/api/cron/close-auctions")).status()).toBe(401);
    expect((await request.get("/api/cron/close-auctions", { headers: { authorization: "Bearer wrong" } })).status()).toBe(401);
  });

  test("API responses with live data are never cached", async ({ request }) => {
    const [a] = await sql`select id from auctions where status = 'ACTIVE' limit 1`;
    const r = await request.get(`/api/auctions/${a.id}`);
    expect(r.headers()["cache-control"]).toContain("no-store");
  });

  test("security headers are set", async ({ request }) => {
    const r = await request.get("/");
    expect(r.headers()["x-frame-options"]).toBe("DENY");
    expect(r.headers()["x-content-type-options"]).toBe("nosniff");
    expect(r.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
  });
});
