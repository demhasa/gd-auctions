import "server-only";
import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  auctions,
  companies,
  favorites,
  inspectionItems,
  inspectionPhotos,
  inspections,
  machinery,
  machineryAttributes,
  machineryCategories,
  machineryDocuments,
  machineryImages,
  purchaseRequests,
  recentlyViewed,
  reservations,
  storedFiles,
  transactions,
  type AttributeDefinition,
} from "@/lib/db/schema";
import type { Session } from "@/lib/auth/session";

export type Viewer = Session | null;

/** Who may download a listing document. */
export function canAccessDocument(
  visibility: string,
  viewer: Viewer,
  sellerCompanyId: string,
): boolean {
  if (viewer?.user.platformRole === "ADMIN") return true;
  if (viewer?.company?.id === sellerCompanyId) return true;
  if (visibility === "PUBLIC") return true;
  if (visibility === "VERIFIED_COMPANIES") return viewer?.company?.verificationStatus === "VERIFIED";
  return false;
}

export async function getMachineDetail(id: string, viewer: Viewer) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [m] = await db.select().from(machinery).where(eq(machinery.id, id));
  if (!m) return null;
  const isOwner = viewer?.company?.id === m.sellerCompanyId;
  const isAdmin = viewer?.user.platformRole === "ADMIN";
  if ((m.status === "DRAFT" || m.status === "REMOVED") && !isOwner && !isAdmin) return null;

  const [category, images, attributes, docs, [seller], [inspection], auctionRows] = await Promise.all([
    db.select().from(machineryCategories).where(eq(machineryCategories.id, m.categoryId)).then((r) => r[0]),
    db.select().from(machineryImages).where(eq(machineryImages.machineryId, id)).orderBy(desc(machineryImages.isMain), asc(machineryImages.position)),
    db.select().from(machineryAttributes).where(eq(machineryAttributes.machineryId, id)),
    db
      .select({
        id: machineryDocuments.id,
        title: machineryDocuments.title,
        docType: machineryDocuments.docType,
        visibility: machineryDocuments.visibility,
        fileId: machineryDocuments.fileId,
        size: storedFiles.sizeBytes,
        mime: storedFiles.mimeType,
      })
      .from(machineryDocuments)
      .innerJoin(storedFiles, eq(storedFiles.id, machineryDocuments.fileId))
      .where(eq(machineryDocuments.machineryId, id))
      .orderBy(asc(machineryDocuments.createdAt)),
    db.select().from(companies).where(eq(companies.id, m.sellerCompanyId)),
    db.select().from(inspections).where(eq(inspections.machineryId, id)),
    db.select().from(auctions).where(eq(auctions.machineryId, id)).orderBy(desc(auctions.createdAt)).limit(1),
  ]);

  const [items, photos, sellerStats] = await Promise.all([
    inspection ? db.select().from(inspectionItems).where(eq(inspectionItems.inspectionId, inspection.id)) : Promise.resolve([]),
    inspection ? db.select().from(inspectionPhotos).where(eq(inspectionPhotos.inspectionId, inspection.id)).orderBy(asc(inspectionPhotos.position)) : Promise.resolve([]),
    db.execute<{ active: number; sold: number }>(sql`
      select
        (select count(*)::int from machinery where seller_company_id = ${m.sellerCompanyId} and status = 'ACTIVE') as active,
        (select count(*)::int from transactions where seller_company_id = ${m.sellerCompanyId} and status = 'COMPLETED') as sold`),
  ]);

  let isFavorite = false;
  let openRequest: typeof purchaseRequests.$inferSelect | null = null;
  let reservedForViewer = false;
  if (viewer) {
    const fav = await db
      .select()
      .from(favorites)
      .where(and(eq(favorites.userId, viewer.user.id), eq(favorites.machineryId, id)));
    isFavorite = fav.length > 0;
    if (viewer.company) {
      const [req] = await db
        .select()
        .from(purchaseRequests)
        .where(and(eq(purchaseRequests.machineryId, id), eq(purchaseRequests.buyerCompanyId, viewer.company.id)))
        .orderBy(desc(purchaseRequests.createdAt))
        .limit(1);
      openRequest = req ?? null;
      const [res] = await db
        .select()
        .from(reservations)
        .where(and(eq(reservations.machineryId, id), eq(reservations.status, "ACTIVE"), eq(reservations.buyerCompanyId, viewer.company.id)));
      reservedForViewer = !!res;
    }
  }

  const schema = (category?.attributeSchema ?? []) as AttributeDefinition[];
  return {
    machine: m,
    category,
    schema,
    images,
    attributes,
    documents: docs.map((d) => ({ ...d, accessible: canAccessDocument(d.visibility, viewer, m.sellerCompanyId) })),
    seller: {
      ...seller,
      activeListings: Number(sellerStats.rows[0]?.active ?? 0),
      completedSales: Number(sellerStats.rows[0]?.sold ?? 0),
    },
    inspection: inspection
      ? {
          ...inspection,
          items,
          photos,
          pdfAccessible: !!inspection.pdfFileId && (isOwner || isAdmin || viewer?.company?.verificationStatus === "VERIFIED"),
        }
      : null,
    auction: auctionRows[0] ?? null,
    isOwner,
    isAdmin,
    isFavorite,
    openRequest,
    reservedForViewer,
  };
}

export async function recordView(machineryId: string, viewer: Viewer, sellerCompanyId: string) {
  if (viewer?.company?.id === sellerCompanyId) return;
  await db.update(machinery).set({ viewCount: sql`${machinery.viewCount} + 1` }).where(eq(machinery.id, machineryId));
  if (viewer) {
    await db
      .insert(recentlyViewed)
      .values({ userId: viewer.user.id, machineryId })
      .onConflictDoUpdate({ target: [recentlyViewed.userId, recentlyViewed.machineryId], set: { viewedAt: new Date() } });
  }
}

export async function similarMachines(categoryId: string, excludeId: string) {
  const rows = await db
    .select({ id: machinery.id })
    .from(machinery)
    .leftJoin(auctions, and(eq(auctions.machineryId, machinery.id), eq(auctions.status, "ACTIVE")))
    .where(
      and(
        eq(machinery.categoryId, categoryId),
        eq(machinery.status, "ACTIVE"),
        ne(machinery.id, excludeId),
        sql`(${machinery.saleType} = 'FIXED_PRICE' or ${auctions.id} is not null)`,
      ),
    )
    .limit(4);
  return rows.map((r) => r.id);
}

export async function sellerTransactionsFor(machineryId: string) {
  return db.select().from(transactions).where(and(eq(transactions.machineryId, machineryId), inArray(transactions.status, ["PENDING_AGREEMENT", "COMPLETED"])));
}
