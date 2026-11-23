import { randomBytes } from "node:crypto";
import { eq, like, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { auctions, companies, companyMembers, machinery, machineryCategories, users } from "@/lib/db/schema";

/**
 * Test fixtures for integration tests against the real database. Everything created here is
 * namespaced with the slug prefix "itest-" and removed by cleanup().
 */
export const PREFIX = "itest-";
const run = randomBytes(3).toString("hex");

export type TestCompany = { companyId: string; userId: string; ip: string };

export async function makeCompany(name: string, role: "SELLER" | "BUYER", verification = "VERIFIED"): Promise<TestCompany> {
  const slug = `${PREFIX}${run}-${name}`;
  const [c] = await db
    .insert(companies)
    .values({
      slug,
      legalName: `ITEST ${name} ${run}`,
      role,
      street: "Teststraße 1",
      postalCode: "10115",
      city: "Berlin",
      businessEmail: `${slug}@example.test`,
      contactPerson: "Test",
      verificationStatus: verification,
    })
    .returning();
  const [u] = await db
    .insert(users)
    .values({ email: `${slug}@example.test`, fullName: `Test ${name}`, passwordHash: "scrypt$1$1$1$x$x" })
    .returning();
  await db.insert(companyMembers).values({ companyId: c.id, userId: u.id, memberRole: "OWNER" });
  return { companyId: c.id, userId: u.id, ip: `10.0.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` };
}

export async function categoryId() {
  const [c] = await db.select({ id: machineryCategories.id }).from(machineryCategories).where(eq(machineryCategories.slug, "other"));
  return c.id;
}

export async function makeMachine(sellerCompanyId: string, saleType: "AUCTION" | "FIXED_PRICE" = "AUCTION", fixedPrice?: string) {
  const [m] = await db
    .insert(machinery)
    .values({
      sellerCompanyId,
      categoryId: await categoryId(),
      title: `ITEST machine ${run}`,
      manufacturer: "Testmaker",
      model: "T-1",
      year: 2020,
      operatingHours: 1000,
      locationCity: "Berlin",
      condition: "GOOD",
      saleType,
      fixedPrice: fixedPrice ?? null,
      status: "ACTIVE",
      publishedAt: new Date(),
    })
    .returning();
  return m.id;
}

export async function makeAuction(
  machineryId: string,
  sellerCompanyId: string,
  opts: { start?: string; inc?: string; reserve?: string | null; buyNow?: string | null; endsInSec?: number; antiSnipe?: boolean } = {},
) {
  const endsAt = new Date(Date.now() + (opts.endsInSec ?? 3600) * 1000);
  const [a] = await db
    .insert(auctions)
    .values({
      machineryId,
      sellerCompanyId,
      startingPrice: opts.start ?? "45000.00",
      minIncrement: opts.inc ?? "1000.00",
      reservePrice: opts.reserve ?? null,
      buyNowPrice: opts.buyNow ?? null,
      startsAt: new Date(Date.now() - 60_000),
      endsAt,
      originalEndsAt: endsAt,
      antiSnipeEnabled: opts.antiSnipe ?? true,
      antiSnipeWindowSec: 120,
      antiSnipeExtensionSec: 120,
    })
    .returning();
  return a.id;
}

export const actorOf = (c: TestCompany) => ({ userId: c.userId, companyId: c.companyId, ip: c.ip });
export const key = () => randomBytes(8).toString("hex");

/** Removes all integration-test data (bids are immutable, so the trigger is disabled briefly). */
export async function cleanup() {
  const ids = (await db.select({ id: companies.id }).from(companies).where(like(companies.slug, `${PREFIX}%`))).map((c) => c.id);
  if (ids.length === 0) return;
  const list = sql.join(ids.map((i) => sql`${i}::uuid`), sql`, `);
  await db.execute(sql`alter table bids disable trigger bids_immutable`);
  try {
    await db.execute(sql`delete from bids where auction_id in (select id from auctions where seller_company_id in (${list})) or bidder_company_id in (${list})`);
    await db.execute(sql`delete from transactions where seller_company_id in (${list})`);
    await db.execute(sql`delete from reservations where buyer_company_id in (${list})`);
    await db.execute(sql`delete from auctions where seller_company_id in (${list})`);
    await db.execute(sql`delete from machinery where seller_company_id in (${list})`);
    await db.execute(sql`delete from suspicious_activity where company_id in (${list})`);
    await db.execute(sql`delete from bid_rejections where company_id in (${list})`);
    await db.execute(sql`delete from users where id in (select user_id from company_members where company_id in (${list}))`);
    await db.execute(sql`delete from companies where id in (${list})`);
  } finally {
    await db.execute(sql`alter table bids enable trigger bids_immutable`);
  }
}
