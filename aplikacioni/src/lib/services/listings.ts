import "server-only";
import { and, asc, eq, inArray, max, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  auctions,
  bids,
  companies,
  inspectionItems,
  inspections,
  machinery,
  machineryAttributes,
  machineryCategories,
  machineryDocuments,
  machineryImages,
  savedSearches,
  storedFiles,
  watchedAuctions,
  type AttributeDefinition,
  type SaleSettings,
} from "@/lib/db/schema";
import { createAuctionForListing, type Actor } from "@/lib/auctions/engine";
import { centsToDb, parseUserAmount, toCents } from "@/lib/money";
import { berlinLocalToUtc } from "@/lib/time";
import type { ListingBasics } from "@/lib/validation";
import { audit } from "./audit";
import { checkCancellations, checkPriceAnomaly } from "./fraud";
import { notifyUsers } from "./notifications";
import { machineMatchesFilters } from "./search";
import { getSettings } from "./settings";
import { deleteBlobIfAny } from "./storage";

export type ListingError =
  | "NOT_FOUND"
  | "FORBIDDEN"
  | "LOCKED"
  | "NOT_VERIFIED"
  | "NO_PHOTO"
  | "PRICE_REQUIRED"
  | "START_IN_PAST"
  | "TOO_MANY_PHOTOS"
  | "RESERVE_BELOW_START"
  | "BUY_NOW_TOO_LOW"
  | "HAS_BIDS"
  | "INVALID_STATE";

type R<T = object> = ({ ok: true } & T) | { ok: false; code: ListingError };

/** Loads a listing and checks that the actor's company owns it. */
export async function ownedListing(machineryId: string, companyId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(machineryId)) return null;
  const [m] = await db.select().from(machinery).where(eq(machinery.id, machineryId));
  if (!m || m.sellerCompanyId !== companyId) return null;
  return m;
}

export async function liveAuction(machineryId: string) {
  const [a] = await db
    .select()
    .from(auctions)
    .where(and(eq(auctions.machineryId, machineryId), eq(auctions.status, "ACTIVE")));
  return a ?? null;
}

export async function createDraft(input: ListingBasics, actor: Actor): Promise<R<{ id: string }>> {
  const [cat] = await db.select({ id: machineryCategories.id }).from(machineryCategories).where(eq(machineryCategories.id, input.categoryId));
  if (!cat) return { ok: false, code: "INVALID_STATE" };
  const [row] = await db
    .insert(machinery)
    .values({ ...input, sellerCompanyId: actor.companyId, createdBy: actor.userId, saleType: "AUCTION", status: "DRAFT" })
    .returning({ id: machinery.id });
  await audit({
    actorUserId: actor.userId,
    actorCompanyId: actor.companyId,
    action: "listing.created",
    entityType: "machinery",
    entityId: row.id,
    ip: actor.ip,
  });
  return { ok: true, id: row.id };
}

export async function updateBasics(machineryId: string, input: ListingBasics, actor: Actor): Promise<R> {
  const m = await ownedListing(machineryId, actor.companyId);
  if (!m) return { ok: false, code: "FORBIDDEN" };
  if (["SOLD", "REMOVED"].includes(m.status)) return { ok: false, code: "INVALID_STATE" };
  const live = await liveAuction(machineryId);
  if (live && live.bidCount > 0) {
    // With bids on the table only descriptive text may change — the machine bidders bid on stays the same.
    await db
      .update(machinery)
      .set({ description: input.description, conditionNotes: input.conditionNotes })
      .where(eq(machinery.id, machineryId));
  } else {
    await db.update(machinery).set(input).where(eq(machinery.id, machineryId));
  }
  await audit({
    actorUserId: actor.userId,
    actorCompanyId: actor.companyId,
    action: "listing.updated",
    entityType: "machinery",
    entityId: machineryId,
    metadata: { limited: !!(live && live.bidCount > 0) },
    ip: actor.ip,
  });
  return { ok: true };
}

export async function saveAttributes(machineryId: string, values: Record<string, string>, actor: Actor): Promise<R> {
  const m = await ownedListing(machineryId, actor.companyId);
  if (!m) return { ok: false, code: "FORBIDDEN" };
  const live = await liveAuction(machineryId);
  if (live && live.bidCount > 0) return { ok: false, code: "LOCKED" };
  const [cat] = await db.select().from(machineryCategories).where(eq(machineryCategories.id, m.categoryId));
  const schema = (cat?.attributeSchema ?? []) as AttributeDefinition[];
  await db.transaction(async (tx) => {
    await tx.delete(machineryAttributes).where(eq(machineryAttributes.machineryId, machineryId));
    const rows = [];
    for (const def of schema) {
      const raw = (values[def.key] ?? "").trim();
      if (!raw) continue;
      if (def.type === "number") {
        const num = Number(raw.replace(/\s/g, "").replace(",", "."));
        if (!Number.isFinite(num) || num < 0 || num > 1e9) continue;
        rows.push({ machineryId, key: def.key, valueNumber: String(num), unit: def.unit ?? null });
      } else if (def.type === "select") {
        if (!def.options?.some((o) => o.value === raw)) continue;
        rows.push({ machineryId, key: def.key, valueText: raw });
      } else {
        rows.push({ machineryId, key: def.key, valueText: raw.slice(0, 200) });
      }
    }
    if (rows.length) await tx.insert(machineryAttributes).values(rows);
  });
  return { ok: true };
}

export type SaleInput =
  | {
      saleType: "AUCTION";
      startingPrice: string;
      reservePrice?: string;
      minIncrement: string;
      buyNowPrice?: string;
      startsAt?: string;
      durationDays: number;
      vatTreatment: "NET_PLUS_VAT" | "MARGIN_SCHEME";
    }
  | { saleType: "FIXED_PRICE"; fixedPrice: string; priceNegotiable: boolean; vatTreatment: "NET_PLUS_VAT" | "MARGIN_SCHEME" };

/** Validates monetary sale settings (pure). */
export function checkSaleInput(input: SaleInput): { ok: true; settings: SaleSettings; fixed: string | null } | { ok: false; code: ListingError } {
  if (input.saleType === "FIXED_PRICE") {
    const price = parseUserAmount(input.fixedPrice);
    if (price === null || price < 100_00) return { ok: false, code: "PRICE_REQUIRED" };
    return { ok: true, settings: {}, fixed: centsToDb(price) };
  }
  const start = parseUserAmount(input.startingPrice);
  const inc = parseUserAmount(input.minIncrement);
  const reserve = input.reservePrice ? parseUserAmount(input.reservePrice) : null;
  const buyNow = input.buyNowPrice ? parseUserAmount(input.buyNowPrice) : null;
  if (start === null || start < 100_00 || inc === null || inc < 1_00) return { ok: false, code: "PRICE_REQUIRED" };
  if (input.reservePrice && reserve === null) return { ok: false, code: "PRICE_REQUIRED" };
  if (input.buyNowPrice && buyNow === null) return { ok: false, code: "PRICE_REQUIRED" };
  if (reserve !== null && reserve < start) return { ok: false, code: "RESERVE_BELOW_START" };
  if (buyNow !== null && (buyNow <= start || (reserve !== null && buyNow < reserve))) return { ok: false, code: "BUY_NOW_TOO_LOW" };
  let startsAt: string | null = null;
  if (input.startsAt) {
    const d = berlinLocalToUtc(input.startsAt);
    if (!d) return { ok: false, code: "PRICE_REQUIRED" };
    if (d.getTime() < Date.now() - 5 * 60_000) return { ok: false, code: "START_IN_PAST" };
    startsAt = d.toISOString();
  }
  return {
    ok: true,
    fixed: null,
    settings: {
      startingPrice: centsToDb(start),
      minIncrement: centsToDb(inc),
      reservePrice: reserve === null ? null : centsToDb(reserve),
      buyNowPrice: buyNow === null ? null : centsToDb(buyNow),
      startsAt,
      durationDays: input.durationDays,
    },
  };
}

export async function saveSaleSettings(machineryId: string, input: SaleInput, actor: Actor): Promise<R> {
  const m = await ownedListing(machineryId, actor.companyId);
  if (!m) return { ok: false, code: "FORBIDDEN" };
  if (["SOLD", "REMOVED", "RESERVED"].includes(m.status)) return { ok: false, code: "INVALID_STATE" };
  // A running auction keeps the terms its bidders saw. Active fixed-price listings may change price, not sale type.
  if (await liveAuction(machineryId)) return { ok: false, code: "LOCKED" };
  if (m.status === "ACTIVE" && m.saleType === "FIXED_PRICE" && input.saleType !== "FIXED_PRICE") {
    return { ok: false, code: "LOCKED" };
  }
  const checked = checkSaleInput(input);
  if (!checked.ok) return checked;
  await db
    .update(machinery)
    .set({
      saleType: input.saleType,
      vatTreatment: input.vatTreatment,
      fixedPrice: checked.fixed,
      priceNegotiable: input.saleType === "FIXED_PRICE" ? input.priceNegotiable : false,
      saleSettings: input.saleType === "AUCTION" ? checked.settings : null,
    })
    .where(eq(machinery.id, machineryId));
  return { ok: true };
}

/** Publishes a draft (or relists a withdrawn / unsold machine). Requires a verified seller. */
export async function publishListing(machineryId: string, actor: Actor): Promise<R> {
  const m = await ownedListing(machineryId, actor.companyId);
  if (!m) return { ok: false, code: "FORBIDDEN" };
  const [company] = await db.select().from(companies).where(eq(companies.id, actor.companyId));
  if (company.verificationStatus !== "VERIFIED") return { ok: false, code: "NOT_VERIFIED" };
  const images = await db.select({ id: machineryImages.id }).from(machineryImages).where(eq(machineryImages.machineryId, machineryId));
  if (images.length === 0) return { ok: false, code: "NO_PHOTO" };
  const live = await liveAuction(machineryId);
  const relistable = m.status === "ACTIVE" && m.saleType === "AUCTION" && !live;
  if (!(m.status === "DRAFT" || m.status === "WITHDRAWN" || relistable)) return { ok: false, code: "INVALID_STATE" };

  let priceCents: number;
  try {
    await db.transaction(async (tx) => {
      const [locked] = await tx.select().from(machinery).where(eq(machinery.id, machineryId)).for("update");
      if (locked.saleType === "AUCTION") {
        const s = locked.saleSettings;
        if (!s?.startingPrice || !s.minIncrement || !s.durationDays) throw new Error("PRICE_REQUIRED");
        const startsAt = s.startsAt && new Date(s.startsAt).getTime() > Date.now() ? new Date(s.startsAt) : new Date();
        const endsAt = new Date(startsAt.getTime() + s.durationDays * 86_400_000);
        priceCents = toCents(s.startingPrice)!;
        await createAuctionForListing(tx, {
          machineryId,
          sellerCompanyId: actor.companyId,
          startingCents: priceCents,
          reserveCents: toCents(s.reservePrice ?? null),
          incrementCents: toCents(s.minIncrement)!,
          buyNowCents: toCents(s.buyNowPrice ?? null),
          startsAt,
          endsAt,
        });
      } else {
        if (!locked.fixedPrice) throw new Error("PRICE_REQUIRED");
        priceCents = toCents(locked.fixedPrice)!;
      }
      await tx
        .update(machinery)
        .set({ status: "ACTIVE", publishedAt: new Date() })
        .where(eq(machinery.id, machineryId));
    });
  } catch (error) {
    if (error instanceof Error && error.message === "PRICE_REQUIRED") return { ok: false, code: "PRICE_REQUIRED" };
    throw error;
  }
  await audit({
    actorUserId: actor.userId,
    actorCompanyId: actor.companyId,
    action: "listing.published",
    entityType: "machinery",
    entityId: machineryId,
    ip: actor.ip,
  });
  await checkPriceAnomaly(machineryId, m.categoryId, priceCents!, actor.companyId);
  await notifySavedSearchMatches(machineryId, m.title, actor.companyId);
  return { ok: true };
}

/** Notifies users whose saved searches match a newly published machine (once per search & machine). */
export async function notifySavedSearchMatches(machineryId: string, title: string, sellerCompanyId: string): Promise<number> {
  const searches = await db.select().from(savedSearches).where(eq(savedSearches.notify, true));
  let matched = 0;
  for (const s of searches) {
    if (!(await machineMatchesFilters(machineryId, s.filters))) continue;
    // Do not notify the seller's own users.
    const own = await db.execute(
      sql`select 1 from company_members where user_id = ${s.userId} and company_id = ${sellerCompanyId}`,
    );
    if (own.rows.length) continue;
    await notifyUsers([s.userId], {
      type: "SAVED_SEARCH_MATCH",
      params: { search: s.name, machine: title },
      link: `/machines/${machineryId}`,
      dedupeKey: `saved-search:${s.id}:${machineryId}`,
    });
    await db.update(savedSearches).set({ lastMatchedAt: new Date() }).where(eq(savedSearches.id, s.id));
    matched++;
  }
  return matched;
}

export async function withdrawListing(machineryId: string, actor: Actor): Promise<R> {
  const m = await ownedListing(machineryId, actor.companyId);
  if (!m) return { ok: false, code: "FORBIDDEN" };
  if (!["ACTIVE", "DRAFT"].includes(m.status)) return { ok: false, code: "INVALID_STATE" };
  const live = await liveAuction(machineryId);
  if (live && live.bidCount > 0) return { ok: false, code: "HAS_BIDS" };
  await db.transaction(async (tx) => {
    if (live) await tx.update(auctions).set({ status: "CANCELLED" }).where(eq(auctions.id, live.id));
    await tx.update(machinery).set({ status: "WITHDRAWN" }).where(eq(machinery.id, machineryId));
  });
  await audit({
    actorUserId: actor.userId,
    actorCompanyId: actor.companyId,
    action: "listing.withdrawn",
    entityType: "machinery",
    entityId: machineryId,
    ip: actor.ip,
  });
  return { ok: true };
}

/** Cancelling an auction that already has bids is allowed but recorded, notified and monitored. */
export async function cancelAuctionWithBids(machineryId: string, reason: string, actor: Actor): Promise<R> {
  const m = await ownedListing(machineryId, actor.companyId);
  if (!m) return { ok: false, code: "FORBIDDEN" };
  const result = await db.transaction(async (tx) => {
    const [a] = await tx
      .select()
      .from(auctions)
      .where(and(eq(auctions.machineryId, machineryId), eq(auctions.status, "ACTIVE")))
      .for("update");
    if (!a) return false;
    await tx.update(auctions).set({ status: "CANCELLED" }).where(eq(auctions.id, a.id));
    await tx.update(machinery).set({ status: "WITHDRAWN" }).where(eq(machinery.id, machineryId));
    const watchers = await tx.select({ userId: watchedAuctions.userId }).from(watchedAuctions).where(eq(watchedAuctions.auctionId, a.id));
    await notifyUsers(
      watchers.map((w) => w.userId),
      {
        type: "AUCTION_COMPLETED",
        params: { machine: m.title, amountCents: toCents(a.currentPrice) ?? 0, outcome: "NO_BIDS" },
        link: `/machines/${machineryId}`,
        dedupeKey: `cancelled:${a.id}`,
      },
      tx,
    );
    await audit(
      {
        actorUserId: actor.userId,
        actorCompanyId: actor.companyId,
        action: "auction.cancelled",
        entityType: "auction",
        entityId: a.id,
        metadata: { reason: reason.slice(0, 500), bidCount: a.bidCount },
        ip: actor.ip,
      },
      tx,
    );
    return true;
  });
  if (!result) return { ok: false, code: "INVALID_STATE" };
  await checkCancellations(actor.companyId, actor.userId);
  return { ok: true };
}

/* ───────────── images ───────────── */

export async function addImage(
  machineryId: string,
  file: { fileId: string; url: string; width?: number; height?: number },
  actor: Actor,
): Promise<R<{ id: string }>> {
  const m = await ownedListing(machineryId, actor.companyId);
  if (!m) return { ok: false, code: "FORBIDDEN" };
  const { maxImagesPerListing } = await getSettings();
  return db.transaction(async (tx) => {
    await tx.select({ id: machinery.id }).from(machinery).where(eq(machinery.id, machineryId)).for("update");
    const [stats] = await tx
      .select({ n: sql<number>`count(*)::int`, maxPos: max(machineryImages.position) })
      .from(machineryImages)
      .where(eq(machineryImages.machineryId, machineryId));
    if (stats.n >= maxImagesPerListing) return { ok: false as const, code: "TOO_MANY_PHOTOS" as const };
    const [row] = await tx
      .insert(machineryImages)
      .values({
        machineryId,
        fileId: file.fileId,
        url: file.url,
        position: (stats.maxPos ?? -1) + 1,
        isMain: stats.n === 0,
        width: file.width ?? null,
        height: file.height ?? null,
      })
      .returning({ id: machineryImages.id });
    return { ok: true as const, id: row.id };
  });
}

async function ownedImage(imageId: string, companyId: string) {
  const [row] = await db
    .select({ image: machineryImages, sellerCompanyId: machinery.sellerCompanyId })
    .from(machineryImages)
    .innerJoin(machinery, eq(machinery.id, machineryImages.machineryId))
    .where(eq(machineryImages.id, imageId));
  return row && row.sellerCompanyId === companyId ? row.image : null;
}

export async function updateImageCaption(imageId: string, caption: string, actor: Actor): Promise<R> {
  const img = await ownedImage(imageId, actor.companyId);
  if (!img) return { ok: false, code: "FORBIDDEN" };
  await db.update(machineryImages).set({ caption: caption.trim().slice(0, 140) || null }).where(eq(machineryImages.id, imageId));
  return { ok: true };
}

export async function setMainImage(imageId: string, actor: Actor): Promise<R> {
  const img = await ownedImage(imageId, actor.companyId);
  if (!img) return { ok: false, code: "FORBIDDEN" };
  await db.transaction(async (tx) => {
    await tx.update(machineryImages).set({ isMain: false }).where(eq(machineryImages.machineryId, img.machineryId));
    await tx.update(machineryImages).set({ isMain: true }).where(eq(machineryImages.id, imageId));
  });
  return { ok: true };
}

export async function moveImage(imageId: string, direction: -1 | 1, actor: Actor): Promise<R> {
  const img = await ownedImage(imageId, actor.companyId);
  if (!img) return { ok: false, code: "FORBIDDEN" };
  const all = await db
    .select()
    .from(machineryImages)
    .where(eq(machineryImages.machineryId, img.machineryId))
    .orderBy(asc(machineryImages.position), asc(machineryImages.createdAt));
  const idx = all.findIndex((i) => i.id === imageId);
  const swap = all[idx + direction];
  if (!swap) return { ok: true };
  const reordered = [...all];
  [reordered[idx], reordered[idx + direction]] = [reordered[idx + direction], reordered[idx]];
  await db.transaction(async (tx) => {
    for (const [pos, item] of reordered.entries()) {
      await tx.update(machineryImages).set({ position: pos }).where(eq(machineryImages.id, item.id));
    }
  });
  return { ok: true };
}

export async function deleteImage(imageId: string, actor: Actor): Promise<R> {
  const img = await ownedImage(imageId, actor.companyId);
  if (!img) return { ok: false, code: "FORBIDDEN" };
  await db.transaction(async (tx) => {
    await tx.delete(machineryImages).where(eq(machineryImages.id, imageId));
    if (img.isMain) {
      const [next] = await tx
        .select({ id: machineryImages.id })
        .from(machineryImages)
        .where(eq(machineryImages.machineryId, img.machineryId))
        .orderBy(asc(machineryImages.position))
        .limit(1);
      if (next) await tx.update(machineryImages).set({ isMain: true }).where(eq(machineryImages.id, next.id));
    }
    if (img.fileId) await tx.delete(storedFiles).where(eq(storedFiles.id, img.fileId));
  });
  await deleteBlobIfAny(img.url);
  return { ok: true };
}

/* ───────────── documents ───────────── */

export async function addDocument(
  machineryId: string,
  input: { fileId: string; title: string; docType: string; visibility: string },
  actor: Actor,
): Promise<R<{ id: string }>> {
  const m = await ownedListing(machineryId, actor.companyId);
  if (!m) return { ok: false, code: "FORBIDDEN" };
  const [row] = await db
    .insert(machineryDocuments)
    .values({ machineryId, ...input })
    .returning({ id: machineryDocuments.id });
  await audit({
    actorUserId: actor.userId,
    actorCompanyId: actor.companyId,
    action: "document.uploaded",
    entityType: "machinery",
    entityId: machineryId,
    metadata: { documentId: row.id, docType: input.docType, visibility: input.visibility },
    ip: actor.ip,
  });
  return { ok: true, id: row.id };
}

export async function deleteDocument(documentId: string, actor: Actor): Promise<R> {
  const [row] = await db
    .select({ doc: machineryDocuments, sellerCompanyId: machinery.sellerCompanyId })
    .from(machineryDocuments)
    .innerJoin(machinery, eq(machinery.id, machineryDocuments.machineryId))
    .where(eq(machineryDocuments.id, documentId));
  if (!row || row.sellerCompanyId !== actor.companyId) return { ok: false, code: "FORBIDDEN" };
  await db.delete(storedFiles).where(eq(storedFiles.id, row.doc.fileId)); // cascades to machinery_documents
  return { ok: true };
}

/* ───────────── inspection ───────────── */

export async function saveInspection(
  machineryId: string,
  input: {
    source: "SELLER" | "INDEPENDENT";
    inspectorName: string | null;
    inspectorOrganization: string | null;
    inspectorQualification: string | null;
    inspectionDate: string;
    overallRating: string;
    summary: string;
    hoursVerified: boolean | null;
    items: { section: string; rating: string; notes: string | null }[];
    pdfFileId?: string | null;
  },
  actor: Actor,
): Promise<R> {
  const m = await ownedListing(machineryId, actor.companyId);
  if (!m) return { ok: false, code: "FORBIDDEN" };
  const live = await liveAuction(machineryId);
  if (live && live.bidCount > 0) return { ok: false, code: "LOCKED" };
  await db.transaction(async (tx) => {
    const [existing] = await tx.select().from(inspections).where(eq(inspections.machineryId, machineryId));
    const values = {
      machineryId,
      source: input.source,
      inspectorName: input.source === "INDEPENDENT" ? input.inspectorName : null,
      inspectorOrganization: input.source === "INDEPENDENT" ? input.inspectorOrganization : null,
      inspectorQualification: input.source === "INDEPENDENT" ? input.inspectorQualification : null,
      inspectionDate: input.inspectionDate,
      overallRating: input.overallRating,
      summary: input.summary,
      hoursVerified: input.hoursVerified,
      createdBy: actor.userId,
      // Any edit removes a previous platform confirmation — it must be confirmed again.
      platformConfirmedAt: null,
      platformConfirmedBy: null,
      ...(input.pdfFileId !== undefined ? { pdfFileId: input.pdfFileId } : {}),
    };
    let id: string;
    if (existing) {
      await tx.update(inspections).set(values).where(eq(inspections.id, existing.id));
      id = existing.id;
      await tx.delete(inspectionItems).where(eq(inspectionItems.inspectionId, id));
    } else {
      const [row] = await tx.insert(inspections).values(values).returning({ id: inspections.id });
      id = row.id;
    }
    if (input.items.length) {
      await tx.insert(inspectionItems).values(input.items.map((i) => ({ ...i, inspectionId: id })));
    }
  });
  await audit({
    actorUserId: actor.userId,
    actorCompanyId: actor.companyId,
    action: "inspection.saved",
    entityType: "machinery",
    entityId: machineryId,
    metadata: { source: input.source },
    ip: actor.ip,
  });
  return { ok: true };
}

/* ───────────── read helpers ───────────── */

export async function sellerHasBids(machineryId: string) {
  const r = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(bids)
    .innerJoin(auctions, eq(auctions.id, bids.auctionId))
    .where(and(eq(auctions.machineryId, machineryId), inArray(auctions.status, ["ACTIVE"])));
  return (r[0]?.n ?? 0) > 0;
}
