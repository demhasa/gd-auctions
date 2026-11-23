import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  auctions,
  companies,
  conversations,
  machinery,
  messages,
  purchaseRequests,
  reservations,
  transactions,
} from "@/lib/db/schema";
import { isUniqueViolation, reserveForBuyer, type Actor } from "@/lib/auctions/engine";
import { centsToDb, toCents, type Cents } from "@/lib/money";
import { audit } from "./audit";
import { notifyCompany } from "./notifications";

export type PurchaseError =
  | "NOT_AVAILABLE"
  | "NOT_NEGOTIABLE"
  | "OFFER_TOO_HIGH"
  | "ALREADY_OPEN"
  | "ALREADY_RESERVED"
  | "INVALID_STATE"
  | "FORBIDDEN"
  | "SELF_PURCHASE";

type Result = { ok: true; id?: string } | { ok: false; code: PurchaseError };

/**
 * A purchase request is NOT a completed purchase. It records the buyer's intent at a price;
 * the seller may accept (which reserves the machine), reject or ask for more information.
 */
export async function createPurchaseRequest(
  input: { machineryId: string; kind: "BUY_NOW" | "OFFER"; offerCents: Cents | null; message: string | null },
  actor: Actor,
): Promise<Result> {
  try {
    return await db.transaction(async (tx) => {
      const [m] = await tx.select().from(machinery).where(eq(machinery.id, input.machineryId)).for("update");
      if (!m || m.status !== "ACTIVE" || m.saleType !== "FIXED_PRICE") return { ok: false as const, code: "NOT_AVAILABLE" as const };
      if (m.sellerCompanyId === actor.companyId) return { ok: false as const, code: "SELF_PURCHASE" as const };
      const listCents = toCents(m.fixedPrice)!;
      let priceCents = listCents;
      if (input.kind === "OFFER") {
        if (!m.priceNegotiable) return { ok: false as const, code: "NOT_NEGOTIABLE" as const };
        if (input.offerCents === null || input.offerCents <= 0) return { ok: false as const, code: "INVALID_STATE" as const };
        if (input.offerCents >= listCents) return { ok: false as const, code: "OFFER_TOO_HIGH" as const };
        priceCents = input.offerCents;
      }
      const [req] = await tx
        .insert(purchaseRequests)
        .values({
          machineryId: m.id,
          buyerCompanyId: actor.companyId,
          sellerCompanyId: m.sellerCompanyId,
          requestedBy: actor.userId,
          kind: input.kind,
          offeredPrice: centsToDb(priceCents),
          message: input.message,
        })
        .returning({ id: purchaseRequests.id });
      const [{ legalName }] = await tx
        .select({ legalName: companies.legalName })
        .from(companies)
        .where(eq(companies.id, actor.companyId));
      await notifyCompany(
        m.sellerCompanyId,
        {
          type: "PURCHASE_REQUEST_RECEIVED",
          params: { machine: m.title, company: legalName, amountCents: priceCents },
          link: `/seller/listings/${m.id}`,
          dedupeKey: `pr-received:${req.id}`,
        },
        tx,
      );
      await audit(
        {
          actorUserId: actor.userId,
          actorCompanyId: actor.companyId,
          action: "purchase_request.created",
          entityType: "purchase_request",
          entityId: req.id,
          metadata: { machineryId: m.id, kind: input.kind, price: centsToDb(priceCents) },
          ip: actor.ip,
        },
        tx,
      );
      return { ok: true as const, id: req.id };
    });
  } catch (error) {
    if (isUniqueViolation(error, "purchase_requests_one_open")) return { ok: false, code: "ALREADY_OPEN" };
    throw error;
  }
}

/**
 * Seller response. ACCEPT locks the machine row, then inserts the reservation: the partial unique
 * index `reservations_one_active` guarantees that two simultaneous accepts cannot both succeed.
 */
export async function respondToPurchaseRequest(
  requestId: string,
  action: "ACCEPT" | "REJECT" | "REQUEST_INFO",
  note: string | null,
  actor: Actor,
): Promise<Result> {
  try {
    return await db.transaction(async (tx) => {
      const [req] = await tx.select().from(purchaseRequests).where(eq(purchaseRequests.id, requestId)).for("update");
      if (!req) return { ok: false as const, code: "INVALID_STATE" as const };
      if (req.sellerCompanyId !== actor.companyId) return { ok: false as const, code: "FORBIDDEN" as const };
      if (!["PENDING", "INFO_REQUESTED"].includes(req.status)) return { ok: false as const, code: "INVALID_STATE" as const };
      const [m] = await tx.select().from(machinery).where(eq(machinery.id, req.machineryId));
      const params = { machine: m.title, amountCents: toCents(req.offeredPrice)!, note: note ?? "" };

      if (action === "ACCEPT") {
        if (m.status !== "ACTIVE") return { ok: false as const, code: "ALREADY_RESERVED" as const };
        await reserveForBuyer(tx, {
          machineryId: m.id,
          sellerCompanyId: m.sellerCompanyId,
          buyerCompanyId: req.buyerCompanyId,
          purchaseRequestId: req.id,
          source: "FIXED_PRICE",
          priceCents: toCents(req.offeredPrice)!,
        });
        await tx
          .update(purchaseRequests)
          .set({ status: "ACCEPTED", sellerNote: note, respondedAt: new Date() })
          .where(eq(purchaseRequests.id, req.id));
        await notifyCompany(
          req.buyerCompanyId,
          { type: "PURCHASE_REQUEST_ACCEPTED", params, link: "/messages", dedupeKey: `pr-accepted:${req.id}` },
          tx,
        );
      } else if (action === "REJECT") {
        await tx
          .update(purchaseRequests)
          .set({ status: "REJECTED", sellerNote: note, respondedAt: new Date() })
          .where(eq(purchaseRequests.id, req.id));
        await notifyCompany(
          req.buyerCompanyId,
          { type: "PURCHASE_REQUEST_REJECTED", params, link: "/buyer/purchases", dedupeKey: `pr-rejected:${req.id}` },
          tx,
        );
      } else {
        if (!note?.trim()) return { ok: false as const, code: "INVALID_STATE" as const };
        await tx
          .update(purchaseRequests)
          .set({ status: "INFO_REQUESTED", sellerNote: note, respondedAt: new Date() })
          .where(eq(purchaseRequests.id, req.id));
        const [conv] = await tx
          .insert(conversations)
          .values({ machineryId: m.id, buyerCompanyId: req.buyerCompanyId, sellerCompanyId: m.sellerCompanyId })
          .onConflictDoUpdate({
            target: [conversations.machineryId, conversations.buyerCompanyId],
            set: { lastMessageAt: new Date() },
          })
          .returning({ id: conversations.id });
        await tx.insert(messages).values({
          conversationId: conv.id,
          machineryId: m.id,
          senderCompanyId: actor.companyId,
          senderUserId: actor.userId,
          recipientCompanyId: req.buyerCompanyId,
          kind: "QUESTION",
          topic: "PRICE",
          body: note,
        });
        await notifyCompany(
          req.buyerCompanyId,
          {
            type: "PURCHASE_REQUEST_INFO",
            params,
            link: `/messages/${conv.id}`,
            dedupeKey: `pr-info:${req.id}:${Date.now()}`,
          },
          tx,
        );
      }
      await audit(
        {
          actorUserId: actor.userId,
          actorCompanyId: actor.companyId,
          action: `purchase_request.${action.toLowerCase()}`,
          entityType: "purchase_request",
          entityId: req.id,
          ip: actor.ip,
        },
        tx,
      );
      return { ok: true as const };
    });
  } catch (error) {
    if (isUniqueViolation(error) || (error instanceof Error && error.message === "MACHINE_NOT_AVAILABLE")) {
      return { ok: false, code: "ALREADY_RESERVED" };
    }
    throw error;
  }
}

export async function withdrawPurchaseRequest(requestId: string, actor: Actor): Promise<Result> {
  const updated = await db
    .update(purchaseRequests)
    .set({ status: "WITHDRAWN" })
    .where(
      and(
        eq(purchaseRequests.id, requestId),
        eq(purchaseRequests.buyerCompanyId, actor.companyId),
        inArray(purchaseRequests.status, ["PENDING", "INFO_REQUESTED"]),
      ),
    )
    .returning({ id: purchaseRequests.id });
  if (updated.length === 0) return { ok: false, code: "INVALID_STATE" };
  await audit({
    actorUserId: actor.userId,
    actorCompanyId: actor.companyId,
    action: "purchase_request.withdrawn",
    entityType: "purchase_request",
    entityId: requestId,
    ip: actor.ip,
  });
  return { ok: true };
}

/** Seller releases a reservation when the deal falls through; the machine becomes available again. */
export async function releaseReservation(machineryId: string, actor: Actor): Promise<Result> {
  return db.transaction(async (tx) => {
    const [m] = await tx.select().from(machinery).where(eq(machinery.id, machineryId)).for("update");
    if (!m || m.sellerCompanyId !== actor.companyId) return { ok: false as const, code: "FORBIDDEN" as const };
    if (m.status !== "RESERVED") return { ok: false as const, code: "INVALID_STATE" as const };
    const [res] = await tx
      .update(reservations)
      .set({ status: "RELEASED", releasedAt: new Date() })
      .where(and(eq(reservations.machineryId, machineryId), eq(reservations.status, "ACTIVE")))
      .returning();
    await tx
      .update(transactions)
      .set({ status: "CANCELLED", cancelledAt: new Date() })
      .where(and(eq(transactions.machineryId, machineryId), eq(transactions.status, "PENDING_AGREEMENT")));
    if (res?.purchaseRequestId) {
      await tx.update(purchaseRequests).set({ status: "CANCELLED" }).where(eq(purchaseRequests.id, res.purchaseRequestId));
    }
    await tx.update(machinery).set({ status: "ACTIVE" }).where(eq(machinery.id, machineryId));
    await audit(
      {
        actorUserId: actor.userId,
        actorCompanyId: actor.companyId,
        action: "reservation.released",
        entityType: "machinery",
        entityId: machineryId,
        ip: actor.ip,
      },
      tx,
    );
    return { ok: true as const };
  });
}

/** Marks the machine as sold once buyer and seller have completed their purchase agreement. */
export async function markSold(machineryId: string, actor: Actor, outsidePlatform = false): Promise<Result> {
  return db.transaction(async (tx) => {
    const [m] = await tx.select().from(machinery).where(eq(machinery.id, machineryId)).for("update");
    if (!m || m.sellerCompanyId !== actor.companyId) return { ok: false as const, code: "FORBIDDEN" as const };
    const now = new Date();
    if (m.status === "RESERVED") {
      const [t] = await tx
        .update(transactions)
        .set({ status: "COMPLETED", completedAt: now })
        .where(and(eq(transactions.machineryId, machineryId), eq(transactions.status, "PENDING_AGREEMENT")))
        .returning();
      await tx
        .update(reservations)
        .set({ status: "CONVERTED", releasedAt: now })
        .where(and(eq(reservations.machineryId, machineryId), eq(reservations.status, "ACTIVE")));
      if (t?.purchaseRequestId) {
        await tx.update(purchaseRequests).set({ status: "COMPLETED" }).where(eq(purchaseRequests.id, t.purchaseRequestId));
      }
      if (t) {
        await notifyCompany(
          t.buyerCompanyId,
          { type: "LISTING_SOLD", params: { machine: m.title }, link: "/buyer/purchases", dedupeKey: `sold:${m.id}` },
          tx,
        );
      }
    } else if (m.status === "ACTIVE" && outsidePlatform) {
      // Sold elsewhere: end any live auction without bids.
      const live = await tx
        .select()
        .from(auctions)
        .where(and(eq(auctions.machineryId, machineryId), eq(auctions.status, "ACTIVE")))
        .for("update");
      if (live[0] && live[0].bidCount > 0) return { ok: false as const, code: "INVALID_STATE" as const };
      if (live[0]) await tx.update(auctions).set({ status: "CANCELLED" }).where(eq(auctions.id, live[0].id));
    } else {
      return { ok: false as const, code: "INVALID_STATE" as const };
    }
    await tx.update(machinery).set({ status: "SOLD", soldAt: now }).where(eq(machinery.id, machineryId));
    await audit(
      {
        actorUserId: actor.userId,
        actorCompanyId: actor.companyId,
        action: "machinery.sold",
        entityType: "machinery",
        entityId: machineryId,
        metadata: { outsidePlatform },
        ip: actor.ip,
      },
      tx,
    );
    return { ok: true as const };
  });
}
