import "server-only";
import { and, asc, desc, eq, isNull, lte, sql } from "drizzle-orm";
import { db, type Tx } from "@/lib/db";
import {
  auctions,
  bids,
  companies,
  companyMembers,
  conversations,
  machinery,
  messages,
  reservations,
  transactions,
  users,
  watchedAuctions,
} from "@/lib/db/schema";
import { centsToDb, toCents, type Cents } from "@/lib/money";
import { audit } from "@/lib/services/audit";
import { notifyCompany, notifyUsers } from "@/lib/services/notifications";
import { getSettings } from "@/lib/services/settings";
import {
  auctionPhase,
  bidderLabels,
  computeExtension,
  determineOutcome,
  minimumNextBid,
  validateBid,
  type AuctionPhase,
  type BidErrorCode,
} from "./rules";

/* ───────────────────────────── types ───────────────────────────── */

export type Actor = { userId: string; companyId: string; ip: string | null };

export type PlaceBidResult =
  | {
      ok: true;
      bidId: string;
      amountCents: Cents;
      duplicate: boolean;
      extended: boolean;
      endsAt: string;
    }
  | { ok: false; code: BidErrorCode; minimumCents?: Cents };

class BidRejected extends Error {
  constructor(
    public code: BidErrorCode,
    public minimumCents?: Cents,
  ) {
    super(code);
  }
}

async function dbNow(tx: Tx): Promise<number> {
  // Server-side clock from Postgres — never the client's clock. clock_timestamp() (not now(), which
  // is the transaction START time) so a bid that waited on the auction row lock is checked against
  // the time it is actually processed, e.g. it cannot slip in after the auction has closed.
  const r = await tx.execute<{ now: string }>(sql`select clock_timestamp() as now`);
  return new Date(r.rows[0].now).getTime();
}

async function lockAuction(tx: Tx, auctionId: string) {
  const rows = await tx.select().from(auctions).where(eq(auctions.id, auctionId)).for("update");
  return rows[0] ?? null;
}

async function machineTitle(tx: Tx, machineryId: string) {
  const [m] = await tx
    .select({ title: machinery.title, status: machinery.status })
    .from(machinery)
    .where(eq(machinery.id, machineryId));
  return m;
}

/* ───────────────────────────── bidding ───────────────────────────── */

/**
 * Places a bid. Everything happens inside ONE transaction holding a row lock on the auction:
 * concurrent bids are serialised, each sees the previous bid's result, so no bid can overwrite
 * another. The idempotency key makes double-clicks and network retries harmless.
 */
export async function placeBid(
  input: { auctionId: string; amountCents: Cents | null; idempotencyKey: string; confirmedHigh?: boolean },
  actor: Actor,
): Promise<PlaceBidResult> {
  try {
    const result = await db.transaction(async (tx) => {
      const auction = await lockAuction(tx, input.auctionId);
      if (!auction) throw new BidRejected("NOT_FOUND");
      // Idempotent replay (checked under the row lock, so simultaneous retries are serialised too).
      const existing = await tx
        .select()
        .from(bids)
        .where(and(eq(bids.auctionId, input.auctionId), eq(bids.idempotencyKey, input.idempotencyKey)));
      if (existing[0]) {
        if (existing[0].bidderUserId !== actor.userId) throw new BidRejected("INVALID_AMOUNT");
        return {
          ok: true as const,
          bidId: existing[0].id,
          amountCents: toCents(existing[0].amount)!,
          duplicate: true,
          extended: false,
          endsAt: auction.endsAt.toISOString(),
        };
      }

      const machine = await machineTitle(tx, auction.machineryId);
      const [bidder] = await tx
        .select({
          companyId: companies.id,
          legalName: companies.legalName,
          role: companies.role,
          verificationStatus: companies.verificationStatus,
          userStatus: users.status,
        })
        .from(companies)
        .innerJoin(companyMembers, eq(companyMembers.companyId, companies.id))
        .innerJoin(users, eq(users.id, companyMembers.userId))
        .where(and(eq(companies.id, actor.companyId), eq(users.id, actor.userId)));
      if (!bidder) throw new BidRejected("NOT_BUYER");

      const nowMs = await dbNow(tx);
      const currentCents = toCents(auction.currentPrice);
      const startingCents = toCents(auction.startingPrice)!;
      const incrementCents = toCents(auction.minIncrement)!;
      const error = validateBid({
        auction: {
          status: auction.status,
          startsAtMs: auction.startsAt.getTime(),
          endsAtMs: auction.endsAt.getTime(),
          startingCents,
          currentCents,
          incrementCents,
          sellerCompanyId: auction.sellerCompanyId,
          leadingCompanyId: auction.leadingCompanyId,
        },
        listingStatus: machine?.status ?? "REMOVED",
        bidder,
        amountCents: input.amountCents,
        nowMs,
        confirmedHigh: input.confirmedHigh ?? false,
      });
      if (error) throw new BidRejected(error.code, error.minimum);
      const amountCents = input.amountCents!;

      const newEnd = computeExtension(
        nowMs,
        auction.endsAt.getTime(),
        auction.antiSnipeEnabled,
        auction.antiSnipeWindowSec,
        auction.antiSnipeExtensionSec,
      );

      const [bid] = await tx
        .insert(bids)
        .values({
          auctionId: auction.id,
          bidderCompanyId: actor.companyId,
          bidderUserId: actor.userId,
          amount: centsToDb(amountCents),
          previousPrice: auction.currentPrice,
          idempotencyKey: input.idempotencyKey,
          causedExtension: newEnd !== null,
          ip: actor.ip,
        })
        .returning();

      const bidderCount = await tx
        .select({ n: sql<number>`count(distinct ${bids.bidderCompanyId})::int` })
        .from(bids)
        .where(eq(bids.auctionId, auction.id));

      const endsAt = newEnd ? new Date(newEnd) : auction.endsAt;
      await tx
        .update(auctions)
        .set({
          currentPrice: centsToDb(amountCents),
          currentBidId: bid.id,
          leadingCompanyId: actor.companyId,
          bidCount: sql`${auctions.bidCount} + 1`,
          bidderCount: bidderCount[0]?.n ?? 1,
          endsAt,
          extensionCount: newEnd ? sql`${auctions.extensionCount} + 1` : auctions.extensionCount,
        })
        .where(eq(auctions.id, auction.id));

      // Bidders automatically follow the auction.
      await tx.insert(watchedAuctions).values({ userId: actor.userId, auctionId: auction.id }).onConflictDoNothing();

      const link = `/machines/${auction.machineryId}`;
      const params = { machine: machine.title, amountCents, company: bidder.legalName };
      await notifyCompany(
        auction.sellerCompanyId,
        { type: "NEW_BID", params, link: `/seller/listings/${auction.machineryId}`, dedupeKey: `new-bid:${bid.id}` },
        tx,
      );
      if (auction.leadingCompanyId && auction.leadingCompanyId !== actor.companyId) {
        await notifyCompany(
          auction.leadingCompanyId,
          { type: "OUTBID", params: { machine: machine.title, amountCents }, link, dedupeKey: `outbid:${bid.id}` },
          tx,
        );
      }
      const reserveCents = toCents(auction.reservePrice);
      if (reserveCents !== null && amountCents >= reserveCents && (currentCents === null || currentCents < reserveCents)) {
        await notifyCompany(
          auction.sellerCompanyId,
          {
            type: "RESERVE_REACHED",
            params: { machine: machine.title },
            link: `/seller/listings/${auction.machineryId}`,
            dedupeKey: `reserve-reached:${auction.id}`,
          },
          tx,
        );
      }
      if (newEnd) {
        const watchers = await tx
          .select({ userId: watchedAuctions.userId })
          .from(watchedAuctions)
          .where(eq(watchedAuctions.auctionId, auction.id));
        await notifyUsers(
          watchers.map((w) => w.userId).filter((id) => id !== actor.userId),
          {
            type: "AUCTION_EXTENDED",
            params: { machine: machine.title, endsAt: endsAt.toISOString() },
            link,
            dedupeKey: `extended:${auction.id}:${auction.extensionCount + 1}`,
          },
          tx,
        );
      }

      await audit(
        {
          actorUserId: actor.userId,
          actorCompanyId: actor.companyId,
          action: "bid.placed",
          entityType: "auction",
          entityId: auction.id,
          metadata: { bidId: bid.id, amount: centsToDb(amountCents), extended: newEnd !== null },
          ip: actor.ip,
        },
        tx,
      );

      return {
        ok: true as const,
        bidId: bid.id,
        amountCents,
        duplicate: false,
        extended: newEnd !== null,
        endsAt: endsAt.toISOString(),
      };
    });
    return result;
  } catch (error) {
    if (error instanceof BidRejected) return { ok: false, code: error.code, minimumCents: error.minimumCents };
    // Unique violation on (auction, idempotency_key) from a perfectly simultaneous retry → treat as duplicate.
    if (isUniqueViolation(error, "bids_idempotency_unique")) {
      const [b] = await db
        .select()
        .from(bids)
        .where(and(eq(bids.auctionId, input.auctionId), eq(bids.idempotencyKey, input.idempotencyKey)));
      if (b) {
        const [a] = await db.select({ endsAt: auctions.endsAt }).from(auctions).where(eq(auctions.id, input.auctionId));
        return { ok: true, bidId: b.id, amountCents: toCents(b.amount)!, duplicate: true, extended: false, endsAt: a.endsAt.toISOString() };
      }
    }
    throw error;
  }
}

export function isUniqueViolation(error: unknown, constraint?: string): boolean {
  const e = error as { code?: string; constraint?: string; cause?: { code?: string; constraint?: string } };
  const code = e?.code ?? e?.cause?.code;
  const name = e?.constraint ?? e?.cause?.constraint;
  return code === "23505" && (!constraint || name === constraint);
}

/* ───────────────────────────── buy now (auction) ───────────────────────────── */

export type BuyNowResult = { ok: true; amountCents: Cents } | { ok: false; code: BidErrorCode };

/**
 * Buy Now ends the auction immediately and reserves the machine for the buyer. It is a
 * commitment to buy — the purchase agreement is still concluded directly with the seller.
 */
export async function buyNowAuction(auctionId: string, actor: Actor, idempotencyKey: string): Promise<BuyNowResult> {
  try {
    return await db.transaction(async (tx) => {
      const auction = await lockAuction(tx, auctionId);
      if (!auction) throw new BidRejected("NOT_FOUND");
      const machine = await machineTitle(tx, auction.machineryId);
      const [bidder] = await tx
        .select({
          companyId: companies.id,
          legalName: companies.legalName,
          role: companies.role,
          verificationStatus: companies.verificationStatus,
          userStatus: users.status,
        })
        .from(companies)
        .innerJoin(companyMembers, eq(companyMembers.companyId, companies.id))
        .innerJoin(users, eq(users.id, companyMembers.userId))
        .where(and(eq(companies.id, actor.companyId), eq(users.id, actor.userId)));
      if (!bidder) throw new BidRejected("NOT_BUYER");
      const buyNowCents = toCents(auction.buyNowPrice);
      const currentCents = toCents(auction.currentPrice);
      const nowMs = await dbNow(tx);
      const error = validateBid({
        auction: {
          status: auction.status,
          startsAtMs: auction.startsAt.getTime(),
          endsAtMs: auction.endsAt.getTime(),
          startingCents: toCents(auction.startingPrice)!,
          currentCents,
          incrementCents: toCents(auction.minIncrement)!,
          sellerCompanyId: auction.sellerCompanyId,
          leadingCompanyId: null, // the leader may also use Buy Now
        },
        listingStatus: machine?.status ?? "REMOVED",
        bidder,
        amountCents: buyNowCents,
        nowMs,
        confirmedHigh: true,
      });
      if (error && error.code !== "TOO_LOW") throw new BidRejected(error.code);
      if (buyNowCents === null || (currentCents !== null && currentCents >= buyNowCents)) {
        throw new BidRejected("BUY_NOW_UNAVAILABLE");
      }

      const [bid] = await tx
        .insert(bids)
        .values({
          auctionId,
          bidderCompanyId: actor.companyId,
          bidderUserId: actor.userId,
          amount: centsToDb(buyNowCents),
          previousPrice: auction.currentPrice,
          isBuyNow: true,
          idempotencyKey,
          ip: actor.ip,
        })
        .returning();
      const now = new Date(nowMs);
      await tx
        .update(auctions)
        .set({
          currentPrice: centsToDb(buyNowCents),
          currentBidId: bid.id,
          leadingCompanyId: actor.companyId,
          bidCount: sql`${auctions.bidCount} + 1`,
          bidderCount: sql`(select count(distinct bidder_company_id) from bids where auction_id = ${auctionId})`,
          status: "CLOSED",
          outcome: "BUY_NOW",
          closedAt: now,
          endsAt: now,
          winningBidId: bid.id,
          sellerDecision: "ACCEPTED",
          sellerDecidedAt: now,
        })
        .where(eq(auctions.id, auctionId));
      await reserveForBuyer(tx, {
        machineryId: auction.machineryId,
        sellerCompanyId: auction.sellerCompanyId,
        buyerCompanyId: actor.companyId,
        auctionId,
        source: "BUY_NOW",
        priceCents: buyNowCents,
      });

      const params = { machine: machine.title, amountCents: buyNowCents, company: bidder.legalName, outcome: "BUY_NOW" };
      await notifyCompany(
        auction.sellerCompanyId,
        { type: "AUCTION_COMPLETED", params, link: `/seller/listings/${auction.machineryId}`, dedupeKey: `closed:${auctionId}` },
        tx,
      );
      await notifyOtherParticipants(tx, auctionId, actor.companyId, auction.machineryId, params);
      await audit(
        {
          actorUserId: actor.userId,
          actorCompanyId: actor.companyId,
          action: "auction.buy_now",
          entityType: "auction",
          entityId: auctionId,
          metadata: { bidId: bid.id, amount: centsToDb(buyNowCents) },
          ip: actor.ip,
        },
        tx,
      );
      return { ok: true as const, amountCents: buyNowCents };
    });
  } catch (error) {
    if (error instanceof BidRejected) return { ok: false, code: error.code };
    if (isUniqueViolation(error)) return { ok: false, code: "BUY_NOW_UNAVAILABLE" };
    throw error;
  }
}

/* ───────────────────────────── closing ───────────────────────────── */

/**
 * Closes one auction if (and only if) it is ACTIVE and its end time has passed by the database
 * clock. Idempotent: running it twice, or concurrently from cron and a page view, closes once.
 */
export async function closeAuction(auctionId: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const auction = await lockAuction(tx, auctionId);
    if (!auction || auction.status !== "ACTIVE") return false;
    const nowMs = await dbNow(tx);
    if (auction.endsAt.getTime() > nowMs) return false;

    const currentCents = toCents(auction.currentPrice);
    const outcome = determineOutcome(auction.bidCount, currentCents, toCents(auction.reservePrice));
    await tx
      .update(auctions)
      .set({
        status: "CLOSED",
        outcome,
        closedAt: new Date(nowMs),
        winningBidId: outcome === "NO_BIDS" ? null : auction.currentBidId,
        sellerDecision: outcome === "NO_BIDS" ? null : "PENDING",
      })
      .where(eq(auctions.id, auctionId));

    const machine = await machineTitle(tx, auction.machineryId);
    const params = { machine: machine.title, amountCents: currentCents ?? 0, outcome };
    const link = `/machines/${auction.machineryId}`;
    await notifyCompany(
      auction.sellerCompanyId,
      { type: "AUCTION_COMPLETED", params, link: `/seller/listings/${auction.machineryId}`, dedupeKey: `closed:${auctionId}` },
      tx,
    );
    if (auction.leadingCompanyId) {
      await notifyCompany(
        auction.leadingCompanyId,
        {
          type: outcome === "RESERVE_MET" ? "AUCTION_WON" : "RESERVE_NOT_REACHED",
          params,
          link,
          dedupeKey: `closed-leader:${auctionId}`,
        },
        tx,
      );
    }
    await notifyOtherParticipants(tx, auctionId, auction.leadingCompanyId, auction.machineryId, params);
    await audit({ action: "auction.closed", entityType: "auction", entityId: auctionId, metadata: { outcome } }, tx);
    return true;
  });
}

async function notifyOtherParticipants(
  tx: Tx,
  auctionId: string,
  excludeCompanyId: string | null,
  machineryId: string,
  params: Record<string, string | number>,
) {
  const watchers = await tx
    .select({ userId: watchedAuctions.userId, companyId: companyMembers.companyId })
    .from(watchedAuctions)
    .leftJoin(companyMembers, eq(companyMembers.userId, watchedAuctions.userId))
    .where(eq(watchedAuctions.auctionId, auctionId));
  await notifyUsers(
    watchers.filter((w) => w.companyId !== excludeCompanyId).map((w) => w.userId),
    { type: "AUCTION_COMPLETED", params, link: `/machines/${machineryId}`, dedupeKey: `closed:${auctionId}` },
    tx,
  );
}

/** Closes every expired auction. Called by the scheduled job and opportunistically by page views. */
export async function closeExpiredAuctions(limit = 50): Promise<number> {
  const due = await db
    .select({ id: auctions.id })
    .from(auctions)
    .where(and(eq(auctions.status, "ACTIVE"), lte(auctions.endsAt, sql`now()`)))
    .orderBy(asc(auctions.endsAt))
    .limit(limit);
  let closed = 0;
  for (const a of due) if (await closeAuction(a.id)) closed++;
  return closed;
}

/** "Ending soon" reminders for watchers, sent once per auction. */
export async function sendEndingSoonReminders(): Promise<number> {
  const { endingSoonMinutes } = await getSettings();
  const due = await db
    .select({ id: auctions.id, machineryId: auctions.machineryId, title: machinery.title })
    .from(auctions)
    .innerJoin(machinery, eq(machinery.id, auctions.machineryId))
    .where(
      and(
        eq(auctions.status, "ACTIVE"),
        isNull(auctions.endingSoonNotifiedAt),
        lte(auctions.startsAt, sql`now()`),
        sql`${auctions.endsAt} > now() and ${auctions.endsAt} <= now() + make_interval(mins => ${endingSoonMinutes})`,
      ),
    );
  for (const a of due) {
    await db.transaction(async (tx) => {
      const locked = await lockAuction(tx, a.id);
      if (!locked || locked.endingSoonNotifiedAt) return;
      const watchers = await tx
        .select({ userId: watchedAuctions.userId })
        .from(watchedAuctions)
        .where(eq(watchedAuctions.auctionId, a.id));
      await notifyUsers(
        watchers.map((w) => w.userId),
        {
          type: "AUCTION_ENDING_SOON",
          params: { machine: a.title, minutes: endingSoonMinutes },
          link: `/machines/${a.machineryId}`,
          dedupeKey: `ending-soon:${a.id}`,
        },
        tx,
      );
      await tx.update(auctions).set({ endingSoonNotifiedAt: new Date() }).where(eq(auctions.id, a.id));
    });
  }
  return due.length;
}

/* ───────────────────────────── seller decisions ───────────────────────────── */

/** Reserves a machine for a buyer. The partial unique index on reservations makes double reservation impossible. */
export async function reserveForBuyer(
  tx: Tx,
  input: {
    machineryId: string;
    sellerCompanyId: string;
    buyerCompanyId: string;
    priceCents: Cents;
    source: "AUCTION" | "FIXED_PRICE" | "BUY_NOW";
    auctionId?: string;
    purchaseRequestId?: string;
  },
) {
  const [m] = await tx.select().from(machinery).where(eq(machinery.id, input.machineryId)).for("update");
  if (!m || m.status !== "ACTIVE") throw new Error("MACHINE_NOT_AVAILABLE");
  await tx.insert(reservations).values({
    machineryId: input.machineryId,
    buyerCompanyId: input.buyerCompanyId,
    auctionId: input.auctionId ?? null,
    purchaseRequestId: input.purchaseRequestId ?? null,
  });
  await tx.update(machinery).set({ status: "RESERVED" }).where(eq(machinery.id, input.machineryId));
  await tx.insert(transactions).values({
    machineryId: input.machineryId,
    sellerCompanyId: input.sellerCompanyId,
    buyerCompanyId: input.buyerCompanyId,
    source: input.source,
    auctionId: input.auctionId ?? null,
    purchaseRequestId: input.purchaseRequestId ?? null,
    agreedPrice: centsToDb(input.priceCents),
  });
  // Contact disclosure at the transaction stage: open (or reuse) the conversation and share contacts.
  const [conv] = await tx
    .insert(conversations)
    .values({
      machineryId: input.machineryId,
      buyerCompanyId: input.buyerCompanyId,
      sellerCompanyId: input.sellerCompanyId,
      contactSharedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [conversations.machineryId, conversations.buyerCompanyId],
      set: { contactSharedAt: new Date(), lastMessageAt: new Date() },
    })
    .returning({ id: conversations.id });
  await tx.insert(messages).values({
    conversationId: conv.id,
    machineryId: input.machineryId,
    recipientCompanyId: input.buyerCompanyId,
    kind: "SYSTEM",
    body: `RESERVED:${input.source}:${centsToDb(input.priceCents)}`,
  });
}

export type DecisionResult = { ok: true } | { ok: false; code: "NOT_FOUND" | "FORBIDDEN" | "INVALID_STATE" };

export async function decideAuctionOutcome(
  auctionId: string,
  decision: "ACCEPT" | "DECLINE",
  actor: Actor,
): Promise<DecisionResult> {
  try {
    return await db.transaction(async (tx) => {
      const auction = await lockAuction(tx, auctionId);
      if (!auction) return { ok: false as const, code: "NOT_FOUND" as const };
      if (auction.sellerCompanyId !== actor.companyId) return { ok: false as const, code: "FORBIDDEN" as const };
      if (auction.status !== "CLOSED" || auction.sellerDecision !== "PENDING" || !auction.winningBidId) {
        return { ok: false as const, code: "INVALID_STATE" as const };
      }
      const [win] = await tx.select().from(bids).where(eq(bids.id, auction.winningBidId));
      const machine = await machineTitle(tx, auction.machineryId);
      const now = new Date();
      await tx
        .update(auctions)
        .set({ sellerDecision: decision === "ACCEPT" ? "ACCEPTED" : "DECLINED", sellerDecidedAt: now })
        .where(eq(auctions.id, auctionId));
      const params = { machine: machine.title, amountCents: toCents(win.amount)! };
      if (decision === "ACCEPT") {
        await reserveForBuyer(tx, {
          machineryId: auction.machineryId,
          sellerCompanyId: auction.sellerCompanyId,
          buyerCompanyId: win.bidderCompanyId,
          auctionId,
          source: "AUCTION",
          priceCents: toCents(win.amount)!,
        });
        await notifyCompany(
          win.bidderCompanyId,
          { type: "OFFER_ACCEPTED", params, link: "/messages", dedupeKey: `decision:${auctionId}` },
          tx,
        );
      } else {
        await notifyCompany(
          win.bidderCompanyId,
          { type: "OFFER_DECLINED", params, link: `/machines/${auction.machineryId}`, dedupeKey: `decision:${auctionId}` },
          tx,
        );
      }
      await audit(
        {
          actorUserId: actor.userId,
          actorCompanyId: actor.companyId,
          action: decision === "ACCEPT" ? "auction.outcome_accepted" : "auction.outcome_declined",
          entityType: "auction",
          entityId: auctionId,
          metadata: { outcome: auction.outcome, winningBidId: win.id },
          ip: actor.ip,
        },
        tx,
      );
      return { ok: true as const, outcome: auction.outcome };
    });
  } catch (error) {
    if (isUniqueViolation(error) || (error instanceof Error && error.message === "MACHINE_NOT_AVAILABLE")) {
      return { ok: false, code: "INVALID_STATE" };
    }
    throw error;
  }
}

/* ───────────────────────────── read model for the UI ───────────────────────────── */

export type PublicBid = {
  id: string;
  amountCents: Cents;
  createdAt: string;
  label: { kind: "you" } | { kind: "anon"; n: number } | { kind: "company"; name: string };
  isBuyNow: boolean;
  causedExtension: boolean;
};

export type AuctionState = {
  id: string;
  machineryId: string;
  phase: AuctionPhase;
  status: string;
  outcome: string | null;
  sellerDecision: string | null;
  startsAt: string;
  endsAt: string;
  originalEndsAt: string;
  serverTime: string;
  startingCents: Cents;
  currentCents: Cents | null;
  minimumCents: Cents;
  incrementCents: Cents;
  buyNowCents: Cents | null;
  buyNowAvailable: boolean;
  hasReserve: boolean;
  reserveMet: boolean | null;
  bidCount: number;
  bidderCount: number;
  extensionCount: number;
  antiSnipe: { enabled: boolean; windowSec: number; extensionSec: number };
  viewer: { isSeller: boolean; isLeading: boolean; hasBid: boolean; isWatching: boolean };
  bids: PublicBid[];
};

/**
 * Builds the auction state for one viewer. Sellers see bidder company names; everyone else
 * sees stable anonymous labels ("Bidder 1"). Reserve amounts are never sent to buyers.
 */
export async function getAuctionState(
  auctionId: string,
  viewer: { userId: string | null; companyId: string | null; isAdmin?: boolean },
  bidLimit = 10,
): Promise<AuctionState | null> {
  let [a] = await db.select().from(auctions).where(eq(auctions.id, auctionId));
  if (!a) return null;
  if (a.status === "ACTIVE" && a.endsAt.getTime() <= Date.now()) {
    await closeAuction(a.id); // lazy close: never show an expired auction as live
    [a] = await db.select().from(auctions).where(eq(auctions.id, auctionId));
  }
  const allBids = await db
    .select({
      id: bids.id,
      amount: bids.amount,
      createdAt: bids.createdAt,
      companyId: bids.bidderCompanyId,
      companyName: companies.legalName,
      isBuyNow: bids.isBuyNow,
      causedExtension: bids.causedExtension,
    })
    .from(bids)
    .innerJoin(companies, eq(companies.id, bids.bidderCompanyId))
    .where(eq(bids.auctionId, auctionId))
    .orderBy(asc(bids.createdAt));
  const labels = bidderLabels(allBids);
  const isSeller = !!viewer.companyId && viewer.companyId === a.sellerCompanyId;
  const showNames = isSeller || !!viewer.isAdmin;
  const recent = allBids.slice(-bidLimit).reverse();
  let isWatching = false;
  if (viewer.userId) {
    const w = await db
      .select({ u: watchedAuctions.userId })
      .from(watchedAuctions)
      .where(and(eq(watchedAuctions.userId, viewer.userId), eq(watchedAuctions.auctionId, auctionId)));
    isWatching = w.length > 0;
  }
  const settings = await getSettings();
  const now = Date.now();
  const currentCents = toCents(a.currentPrice);
  const reserveCents = toCents(a.reservePrice);
  const buyNowCents = toCents(a.buyNowPrice);
  const phase = auctionPhase(a.status, a.startsAt.getTime(), a.endsAt.getTime(), now, settings.endingSoonMinutes);
  return {
    id: a.id,
    machineryId: a.machineryId,
    phase,
    status: a.status,
    outcome: a.outcome,
    sellerDecision: a.sellerDecision,
    startsAt: a.startsAt.toISOString(),
    endsAt: a.endsAt.toISOString(),
    originalEndsAt: a.originalEndsAt.toISOString(),
    serverTime: new Date(now).toISOString(),
    startingCents: toCents(a.startingPrice)!,
    currentCents,
    minimumCents: minimumNextBid(toCents(a.startingPrice)!, currentCents, toCents(a.minIncrement)!),
    incrementCents: toCents(a.minIncrement)!,
    buyNowCents,
    buyNowAvailable:
      buyNowCents !== null && (phase === "LIVE" || phase === "ENDING") && (currentCents === null || currentCents < buyNowCents),
    hasReserve: reserveCents !== null,
    reserveMet: reserveCents === null ? null : currentCents !== null && currentCents >= reserveCents,
    bidCount: a.bidCount,
    bidderCount: a.bidderCount,
    extensionCount: a.extensionCount,
    antiSnipe: { enabled: a.antiSnipeEnabled, windowSec: a.antiSnipeWindowSec, extensionSec: a.antiSnipeExtensionSec },
    viewer: {
      isSeller,
      isLeading: !!viewer.companyId && a.leadingCompanyId === viewer.companyId,
      hasBid: !!viewer.companyId && allBids.some((b) => b.companyId === viewer.companyId),
      isWatching,
    },
    bids: recent.map((b) => ({
      id: b.id,
      amountCents: toCents(b.amount)!,
      createdAt: b.createdAt.toISOString(),
      label:
        viewer.companyId && b.companyId === viewer.companyId
          ? { kind: "you" as const }
          : showNames
            ? { kind: "company" as const, name: b.companyName }
            : { kind: "anon" as const, n: labels.get(b.companyId) ?? 0 },
      isBuyNow: b.isBuyNow,
      causedExtension: b.causedExtension,
    })),
  };
}

/** Creates the auction row when a listing is published, snapshotting the anti-sniping rules. */
export async function createAuctionForListing(
  tx: Tx,
  input: {
    machineryId: string;
    sellerCompanyId: string;
    startingCents: Cents;
    reserveCents: Cents | null;
    incrementCents: Cents;
    buyNowCents: Cents | null;
    startsAt: Date;
    endsAt: Date;
  },
) {
  const s = await getSettings();
  const [row] = await tx
    .insert(auctions)
    .values({
      machineryId: input.machineryId,
      sellerCompanyId: input.sellerCompanyId,
      startingPrice: centsToDb(input.startingCents),
      reservePrice: input.reserveCents === null ? null : centsToDb(input.reserveCents),
      minIncrement: centsToDb(input.incrementCents),
      buyNowPrice: input.buyNowCents === null ? null : centsToDb(input.buyNowCents),
      startsAt: input.startsAt,
      endsAt: input.endsAt,
      originalEndsAt: input.endsAt,
      antiSnipeEnabled: s.antiSnipeEnabled,
      antiSnipeWindowSec: s.antiSnipeWindowSec,
      antiSnipeExtensionSec: s.antiSnipeExtensionSec,
    })
    .returning({ id: auctions.id });
  return row.id;
}

export async function latestAuctionForMachine(machineryId: string) {
  const [a] = await db
    .select()
    .from(auctions)
    .where(eq(auctions.machineryId, machineryId))
    .orderBy(desc(auctions.createdAt))
    .limit(1);
  return a ?? null;
}


let lastSweep = 0;
/**
 * Opportunistic, throttled sweep (at most once per minute per server instance) triggered by
 * marketplace traffic. Complements the scheduled job; correctness never depends on it.
 */
export async function maybeSweepExpired(): Promise<void> {
  if (Date.now() - lastSweep < 60_000) return;
  lastSweep = Date.now();
  try {
    await closeExpiredAuctions(20);
  } catch (error) {
    console.error("Opportunistic auction sweep failed", error);
  }
}
