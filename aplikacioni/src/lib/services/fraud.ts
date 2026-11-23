import "server-only";
import { and, eq, gt, inArray, ne, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  auctions,
  bidRejections,
  bids,
  companies,
  companyMembers,
  sessions,
  suspiciousActivity,
} from "@/lib/db/schema";

/**
 * Rule-based anti-fraud checks (MVP). Rules only FLAG activity for an administrator;
 * they never block, accuse or sanction anyone automatically.
 */
export type FlagInput = {
  rule: string;
  severity: "LOW" | "MEDIUM" | "HIGH";
  companyId?: string | null;
  userId?: string | null;
  entityType?: string;
  entityId?: string;
  details?: Record<string, unknown>;
  dedupeKey: string;
};

export async function flag(input: FlagInput): Promise<void> {
  await db
    .insert(suspiciousActivity)
    .values({
      rule: input.rule,
      severity: input.severity,
      companyId: input.companyId ?? null,
      userId: input.userId ?? null,
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
      details: input.details ?? {},
      dedupeKey: input.dedupeKey,
    })
    .onConflictDoNothing({ target: suspiciousActivity.dedupeKey });
}

const hourBucket = () => new Date().toISOString().slice(0, 13);
const dayBucket = () => new Date().toISOString().slice(0, 10);

export async function recordBidRejection(input: {
  auctionId: string | null;
  companyId: string | null;
  userId: string | null;
  amount: string | null;
  reason: string;
  ip: string | null;
}): Promise<void> {
  let auctionId = input.auctionId;
  if (auctionId) {
    const exists = await db.select({ id: auctions.id }).from(auctions).where(eq(auctions.id, auctionId));
    if (exists.length === 0) auctionId = null;
  }
  await db.insert(bidRejections).values({ ...input, auctionId });

  if (input.reason === "SELF_BID") {
    await flag({
      rule: "SELF_BID_ATTEMPT",
      severity: "MEDIUM",
      companyId: input.companyId,
      userId: input.userId,
      entityType: "auction",
      entityId: auctionId ?? undefined,
      dedupeKey: `self-bid:${input.userId}:${auctionId}`,
    });
  }
  if (!input.userId) return;
  const recent = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(bidRejections)
    .where(and(eq(bidRejections.userId, input.userId), gt(bidRejections.createdAt, sql`now() - interval '10 minutes'`)));
  if ((recent[0]?.n ?? 0) >= 6) {
    await flag({
      rule: "FAILED_BIDS",
      severity: "LOW",
      companyId: input.companyId,
      userId: input.userId,
      details: { rejectionsLast10Min: recent[0]?.n },
      dedupeKey: `failed-bids:${input.userId}:${hourBucket()}`,
    });
  }
}

/** Runs after a successful bid (outside the bid transaction). */
export async function checkBidPatterns(input: {
  auctionId: string;
  sellerCompanyId: string;
  companyId: string;
  userId: string;
  ip: string | null;
}): Promise<void> {
  // 1. Unusually frequent bidding by one company on one auction.
  const freq = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(bids)
    .where(
      and(
        eq(bids.auctionId, input.auctionId),
        eq(bids.bidderCompanyId, input.companyId),
        gt(bids.createdAt, sql`now() - interval '2 minutes'`),
      ),
    );
  if ((freq[0]?.n ?? 0) >= 5) {
    await flag({
      rule: "BID_FREQUENCY",
      severity: "LOW",
      companyId: input.companyId,
      userId: input.userId,
      entityType: "auction",
      entityId: input.auctionId,
      details: { bidsLast2Min: freq[0]?.n },
      dedupeKey: `bid-frequency:${input.companyId}:${input.auctionId}:${hourBucket()}`,
    });
  }
  if (!input.ip) return;

  // 2. Different companies bidding on the same auction from the same IP address.
  const sameIp = await db
    .selectDistinct({ companyId: bids.bidderCompanyId })
    .from(bids)
    .where(and(eq(bids.auctionId, input.auctionId), eq(bids.ip, input.ip), ne(bids.bidderCompanyId, input.companyId)));
  if (sameIp.length > 0) {
    await flag({
      rule: "SHARED_IP_BIDDING",
      severity: "HIGH",
      companyId: input.companyId,
      userId: input.userId,
      entityType: "auction",
      entityId: input.auctionId,
      details: { otherCompanies: sameIp.map((r) => r.companyId) },
      dedupeKey: `shared-ip:${input.auctionId}:${input.companyId}`,
    });
  }

  // 3. Bid placed from an IP address recently used by the seller's own users (possible shill bidding).
  const sellerUsers = db
    .select({ userId: companyMembers.userId })
    .from(companyMembers)
    .where(eq(companyMembers.companyId, input.sellerCompanyId));
  const sellerIp = await db
    .select({ id: sessions.id })
    .from(sessions)
    .where(and(inArray(sessions.userId, sellerUsers), eq(sessions.ip, input.ip)))
    .limit(1);
  if (sellerIp.length > 0) {
    await flag({
      rule: "SELLER_IP_BIDDING",
      severity: "HIGH",
      companyId: input.companyId,
      userId: input.userId,
      entityType: "auction",
      entityId: input.auctionId,
      details: { sellerCompanyId: input.sellerCompanyId },
      dedupeKey: `seller-ip:${input.auctionId}:${input.companyId}`,
    });
  }
}

export async function checkDuplicateCompany(
  companyId: string,
  vatId: string | null,
  legalName: string,
  postalCode: string,
): Promise<void> {
  const conditions = [
    sql`(lower(${companies.legalName}) = lower(${legalName}) and ${companies.postalCode} = ${postalCode})`,
  ];
  if (vatId) conditions.push(sql`upper(replace(${companies.vatId}, ' ', '')) = upper(replace(${vatId}, ' ', ''))`);
  const dupes = await db
    .select({ id: companies.id, legalName: companies.legalName })
    .from(companies)
    .where(and(ne(companies.id, companyId), sql`(${sql.join(conditions, sql` or `)})`));
  if (dupes.length > 0) {
    await flag({
      rule: "DUPLICATE_COMPANY",
      severity: "MEDIUM",
      companyId,
      entityType: "company",
      entityId: companyId,
      details: { matches: dupes },
      dedupeKey: `duplicate-company:${companyId}`,
    });
  }
}

export async function checkLoginFailures(email: string, failures: number): Promise<void> {
  if (failures >= 8) {
    await flag({
      rule: "LOGIN_FAILURES",
      severity: "LOW",
      details: { email: email.toLowerCase(), failuresIn15Min: failures },
      dedupeKey: `login-failures:${email.toLowerCase()}:${hourBucket()}`,
    });
  }
}

export async function checkCancellations(companyId: string, userId: string): Promise<void> {
  const rows = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(auctions)
    .where(
      and(
        eq(auctions.sellerCompanyId, companyId),
        eq(auctions.status, "CANCELLED"),
        gt(auctions.updatedAt, sql`now() - interval '30 days'`),
        gt(auctions.bidCount, 0),
      ),
    );
  if ((rows[0]?.n ?? 0) >= 2) {
    await flag({
      rule: "CANCELLATIONS",
      severity: "MEDIUM",
      companyId,
      userId,
      details: { cancelledWithBidsLast30Days: rows[0]?.n },
      dedupeKey: `cancellations:${companyId}:${dayBucket()}`,
    });
  }
}

/** Flags a listing whose price is far below comparable active listings in the same category. */
export async function checkPriceAnomaly(
  machineryId: string,
  categoryId: string,
  priceCents: number,
  companyId: string,
): Promise<void> {
  const rows = await db.execute<{ avg: string | null; n: number }>(sql`
    select avg(coalesce(a.starting_price, m.fixed_price)) as avg, count(*)::int as n
    from machinery m left join auctions a on a.machinery_id = m.id and a.status = 'ACTIVE'
    where m.category_id = ${categoryId} and m.status = 'ACTIVE' and m.id <> ${machineryId}`);
  const avg = Number(rows.rows[0]?.avg ?? 0);
  const n = Number(rows.rows[0]?.n ?? 0);
  if (n >= 3 && avg > 0 && priceCents / 100 < avg * 0.2) {
    await flag({
      rule: "PRICE_ANOMALY",
      severity: "LOW",
      companyId,
      entityType: "machinery",
      entityId: machineryId,
      details: { price: priceCents / 100, categoryAverage: Math.round(avg), comparables: n },
      dedupeKey: `price-anomaly:${machineryId}`,
    });
  }
}
