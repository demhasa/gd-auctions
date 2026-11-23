import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { auctions, bids, conversations, machinery, notifications, purchaseRequests, reservations, transactions } from "@/lib/db/schema";
import { buyNowAuction, closeAuction, decideAuctionOutcome, placeBid } from "@/lib/auctions/engine";
import { createPurchaseRequest, respondToPurchaseRequest } from "@/lib/services/purchases";
import { actorOf, cleanup, key, makeAuction, makeCompany, makeMachine, type TestCompany } from "../support/fixtures";

const hasDb = !!process.env.DATABASE_URL;
const d = hasDb ? describe : describe.skip;

let seller: TestCompany;
let buyers: TestCompany[];
let unverified: TestCompany;

d("auction engine (integration, real Postgres)", () => {
  beforeAll(async () => {
    await cleanup();
    seller = await makeCompany("seller", "SELLER");
    buyers = [];
    for (let i = 0; i < 6; i++) buyers.push(await makeCompany(`buyer${i}`, "BUYER"));
    unverified = await makeCompany("unverified", "BUYER", "PENDING_REVIEW");
  });
  afterAll(async () => {
    await cleanup();
  });

  it("accepts a valid bid sequence and notifies the outbid company and the seller", async () => {
    const m = await makeMachine(seller.companyId);
    const a = await makeAuction(m, seller.companyId);
    expect((await placeBid({ auctionId: a, amountCents: 4_500_000, idempotencyKey: key() }, actorOf(buyers[0]))).ok).toBe(true);
    expect((await placeBid({ auctionId: a, amountCents: 4_700_000, idempotencyKey: key() }, actorOf(buyers[1]))).ok).toBe(true);
    const r3 = await placeBid({ auctionId: a, amountCents: 4_900_000, idempotencyKey: key() }, actorOf(buyers[0]));
    expect(r3.ok).toBe(true);
    const [row] = await db.select().from(auctions).where(eq(auctions.id, a));
    expect(row.currentPrice).toBe("49000.00");
    expect(row.leadingCompanyId).toBe(buyers[0].companyId);
    expect(row.bidCount).toBe(3);
    expect(row.bidderCount).toBe(2);
    const outbid = await db.select().from(notifications).where(and(eq(notifications.userId, buyers[1].userId), eq(notifications.type, "OUTBID")));
    expect(outbid.length).toBe(1);
    const newBid = await db.select().from(notifications).where(and(eq(notifications.userId, seller.userId), eq(notifications.type, "NEW_BID")));
    expect(newBid.length).toBeGreaterThanOrEqual(3);
  });

  it("enforces the minimum increment, blocks self-bidding and unverified companies", async () => {
    const m = await makeMachine(seller.companyId);
    const a = await makeAuction(m, seller.companyId);
    await placeBid({ auctionId: a, amountCents: 4_500_000, idempotencyKey: key() }, actorOf(buyers[0]));
    const low = await placeBid({ auctionId: a, amountCents: 4_550_000, idempotencyKey: key() }, actorOf(buyers[1]));
    expect(low).toEqual({ ok: false, code: "TOO_LOW", minimumCents: 4_600_000 });
    expect((await placeBid({ auctionId: a, amountCents: 5_000_000, idempotencyKey: key() }, actorOf(seller)))).toMatchObject({ ok: false, code: "SELF_BID" });
    expect((await placeBid({ auctionId: a, amountCents: 5_000_000, idempotencyKey: key() }, actorOf(unverified)))).toMatchObject({ ok: false, code: "NOT_VERIFIED" });
    // A user cannot act for a company it does not belong to.
    expect((await placeBid({ auctionId: a, amountCents: 5_000_000, idempotencyKey: key() }, { ...actorOf(buyers[1]), companyId: buyers[2].companyId }))).toMatchObject({ ok: false, code: "NOT_BUYER" });
  });

  it("is idempotent: the same key twice creates exactly one bid", async () => {
    const m = await makeMachine(seller.companyId);
    const a = await makeAuction(m, seller.companyId);
    const k = key();
    const [r1, r2] = await Promise.all([
      placeBid({ auctionId: a, amountCents: 4_500_000, idempotencyKey: k }, actorOf(buyers[0])),
      placeBid({ auctionId: a, amountCents: 4_500_000, idempotencyKey: k }, actorOf(buyers[0])),
    ]);
    expect(r1.ok && r2.ok).toBe(true);
    expect([r1, r2].filter((r) => r.ok && r.duplicate).length).toBe(1);
    const count = await db.$count(bids, eq(bids.auctionId, a));
    expect(count).toBe(1);
  });

  it("serialises simultaneous identical bids: exactly one wins, none overwrite each other", async () => {
    const m = await makeMachine(seller.companyId);
    const a = await makeAuction(m, seller.companyId);
    const results = await Promise.all(
      buyers.map((b) => placeBid({ auctionId: a, amountCents: 4_500_000, idempotencyKey: key() }, actorOf(b))),
    );
    expect(results.filter((r) => r.ok).length).toBe(1);
    expect(results.filter((r) => !r.ok && r.code === "TOO_LOW").length).toBe(buyers.length - 1);
    const [row] = await db.select().from(auctions).where(eq(auctions.id, a));
    expect(row.bidCount).toBe(1);
  });

  it("keeps a consistent, strictly increasing history under concurrent different bids", async () => {
    const m = await makeMachine(seller.companyId);
    const a = await makeAuction(m, seller.companyId);
    const amounts = [4_500_000, 4_600_000, 4_700_000, 4_800_000, 4_900_000, 5_000_000];
    const results = await Promise.all(
      buyers.map((b, i) => placeBid({ auctionId: a, amountCents: amounts[i], idempotencyKey: key() }, actorOf(b))),
    );
    const accepted = results.filter((r) => r.ok);
    expect(accepted.length).toBeGreaterThanOrEqual(1);
    const history = await db.select().from(bids).where(eq(bids.auctionId, a)).orderBy(asc(bids.createdAt), asc(bids.amount));
    const [row] = await db.select().from(auctions).where(eq(auctions.id, a));
    expect(row.bidCount).toBe(history.length);
    expect(history.length).toBe(accepted.length);
    for (let i = 1; i < history.length; i++) expect(Number(history[i].amount)).toBeGreaterThanOrEqual(Number(history[i - 1].amount) + 1000);
    expect(row.currentPrice).toBe(history[history.length - 1].amount);
  });

  it("extends the auction when a bid arrives in the anti-sniping window", async () => {
    const m = await makeMachine(seller.companyId);
    const a = await makeAuction(m, seller.companyId, { endsInSec: 60 });
    const r = await placeBid({ auctionId: a, amountCents: 4_500_000, idempotencyKey: key() }, actorOf(buyers[0]));
    expect(r.ok && r.extended).toBe(true);
    const [row] = await db.select().from(auctions).where(eq(auctions.id, a));
    expect(row.extensionCount).toBe(1);
    const remaining = row.endsAt.getTime() - Date.now();
    expect(remaining).toBeGreaterThan(100_000);
    expect(remaining).toBeLessThanOrEqual(121_000);
  });

  it("closes exactly once, never auto-sells below reserve, and rejects bids afterwards", async () => {
    const m = await makeMachine(seller.companyId);
    const a = await makeAuction(m, seller.companyId, { reserve: "95000.00", antiSnipe: false });
    await placeBid({ auctionId: a, amountCents: 4_500_000, idempotencyKey: key() }, actorOf(buyers[0]));
    await db.update(auctions).set({ endsAt: new Date(Date.now() - 1000) }).where(eq(auctions.id, a));
    const [c1, c2] = await Promise.all([closeAuction(a), closeAuction(a)]);
    expect([c1, c2].filter(Boolean).length).toBe(1);
    const [row] = await db.select().from(auctions).where(eq(auctions.id, a));
    expect(row.status).toBe("CLOSED");
    expect(row.outcome).toBe("RESERVE_NOT_MET");
    expect(row.sellerDecision).toBe("PENDING");
    const [mach] = await db.select().from(machinery).where(eq(machinery.id, m));
    expect(mach.status).toBe("ACTIVE"); // not sold automatically
    expect(await placeBid({ auctionId: a, amountCents: 9_900_000, idempotencyKey: key() }, actorOf(buyers[1]))).toMatchObject({ ok: false, code: "CLOSED" });
  });

  it("lets the seller accept the result: reservation, transaction and contact sharing", async () => {
    const m = await makeMachine(seller.companyId);
    const a = await makeAuction(m, seller.companyId, { antiSnipe: false });
    await placeBid({ auctionId: a, amountCents: 4_500_000, idempotencyKey: key() }, actorOf(buyers[2]));
    await db.update(auctions).set({ endsAt: new Date(Date.now() - 1000) }).where(eq(auctions.id, a));
    await closeAuction(a);
    expect(await decideAuctionOutcome(a, "ACCEPT", actorOf(buyers[0]))).toEqual({ ok: false, code: "FORBIDDEN" });
    expect((await decideAuctionOutcome(a, "ACCEPT", actorOf(seller))).ok).toBe(true);
    expect((await decideAuctionOutcome(a, "ACCEPT", actorOf(seller))).ok).toBe(false); // only once
    const [mach] = await db.select().from(machinery).where(eq(machinery.id, m));
    expect(mach.status).toBe("RESERVED");
    expect(await db.$count(reservations, and(eq(reservations.machineryId, m), eq(reservations.status, "ACTIVE")))).toBe(1);
    expect(await db.$count(transactions, eq(transactions.machineryId, m))).toBe(1);
    const [conv] = await db.select().from(conversations).where(eq(conversations.machineryId, m));
    expect(conv.contactSharedAt).not.toBeNull();
  });

  it("Buy Now ends the auction and reserves the machine (but is not a completed purchase)", async () => {
    const m = await makeMachine(seller.companyId);
    const a = await makeAuction(m, seller.companyId, { buyNow: "60000.00" });
    const r = await buyNowAuction(a, actorOf(buyers[3]), key());
    expect(r).toEqual({ ok: true, amountCents: 6_000_000 });
    const [row] = await db.select().from(auctions).where(eq(auctions.id, a));
    expect(row.outcome).toBe("BUY_NOW");
    const [t] = await db.select().from(transactions).where(eq(transactions.machineryId, m));
    expect(t.status).toBe("PENDING_AGREEMENT");
    expect((await buyNowAuction(a, actorOf(buyers[4]), key())).ok).toBe(false);
  });

  it("keeps bid history immutable at the database level", async () => {
    const [b] = await db.select().from(bids).limit(1);
    await expect(db.execute(sql`update bids set amount = 1 where id = ${b.id}`)).rejects.toThrow();
    await expect(db.execute(sql`delete from bids where id = ${b.id}`)).rejects.toThrow();
  });

  it("prevents two buyers from reserving the same fixed-price machine simultaneously", async () => {
    const m = await makeMachine(seller.companyId, "FIXED_PRICE", "78000.00");
    const r1 = await createPurchaseRequest({ machineryId: m, kind: "BUY_NOW", offerCents: null, message: null }, actorOf(buyers[0]));
    const r2 = await createPurchaseRequest({ machineryId: m, kind: "BUY_NOW", offerCents: null, message: null }, actorOf(buyers[1]));
    expect(r1.ok && r2.ok).toBe(true);
    // The same buyer cannot open a second request.
    expect(await createPurchaseRequest({ machineryId: m, kind: "BUY_NOW", offerCents: null, message: null }, actorOf(buyers[0]))).toEqual({ ok: false, code: "ALREADY_OPEN" });
    const ids = (await db.select({ id: purchaseRequests.id }).from(purchaseRequests).where(eq(purchaseRequests.machineryId, m))).map((r) => r.id);
    const results = await Promise.all(ids.map((id) => respondToPurchaseRequest(id, "ACCEPT", null, actorOf(seller))));
    expect(results.filter((r) => r.ok).length).toBe(1);
    expect(results.filter((r) => !r.ok && r.code === "ALREADY_RESERVED").length).toBe(1);
    expect(await db.$count(reservations, and(eq(reservations.machineryId, m), eq(reservations.status, "ACTIVE")))).toBe(1);
  });
});
