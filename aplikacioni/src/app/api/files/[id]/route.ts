import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { companyMembers, inspections, machinery, machineryDocuments, machineryImages, storedFiles } from "@/lib/db/schema";
import { getSession } from "@/lib/auth/session";
import { canAccessDocument } from "@/lib/services/machine-detail";
import { isUuid } from "@/lib/http";

/**
 * Serves files stored in Postgres. Public listing photos are cacheable; every private
 * document is checked against the viewer's rights on each request and never cached publicly.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!isUuid(id)) return new Response("Not found", { status: 404 });
  const [file] = await db
    .select({
      id: storedFiles.id,
      purpose: storedFiles.purpose,
      ownerCompanyId: storedFiles.ownerCompanyId,
      storage: storedFiles.storage,
      url: storedFiles.url,
      mimeType: storedFiles.mimeType,
      originalName: storedFiles.originalName,
    })
    .from(storedFiles)
    .where(eq(storedFiles.id, id));
  if (!file) return new Response("Not found", { status: 404 });
  if (file.storage === "BLOB" && file.url) return Response.redirect(file.url, 302);

  const session = await getSession();
  const isAdmin = session?.user.platformRole === "ADMIN";
  const isOwner = !!session?.company && session.company.id === file.ownerCompanyId;
  let allowed = false;
  let isPublic = false;

  switch (file.purpose) {
    case "LISTING_IMAGE":
    case "COMPANY_LOGO": {
      const [img] = await db
        .select({ status: machinery.status })
        .from(machineryImages)
        .innerJoin(machinery, eq(machinery.id, machineryImages.machineryId))
        .where(eq(machineryImages.fileId, id));
      isPublic = file.purpose === "COMPANY_LOGO" || (!!img && !["DRAFT", "REMOVED"].includes(img.status));
      allowed = isPublic || isOwner || isAdmin;
      break;
    }
    case "LISTING_DOCUMENT": {
      const [doc] = await db
        .select({ visibility: machineryDocuments.visibility, seller: machinery.sellerCompanyId, status: machinery.status })
        .from(machineryDocuments)
        .innerJoin(machinery, eq(machinery.id, machineryDocuments.machineryId))
        .where(eq(machineryDocuments.fileId, id));
      allowed =
        !!doc &&
        canAccessDocument(doc.visibility, session, doc.seller) &&
        (!["DRAFT", "REMOVED"].includes(doc.status) || isOwner || isAdmin);
      break;
    }
    case "INSPECTION_PDF": {
      const [insp] = await db
        .select({ seller: machinery.sellerCompanyId })
        .from(inspections)
        .innerJoin(machinery, eq(machinery.id, inspections.machineryId))
        .where(eq(inspections.pdfFileId, id));
      allowed = isOwner || isAdmin || (!!insp && session?.company?.verificationStatus === "VERIFIED");
      break;
    }
    case "VERIFICATION_DOCUMENT": {
      if (isAdmin) allowed = true;
      else if (session && file.ownerCompanyId) {
        const [member] = await db
          .select({ c: companyMembers.companyId })
          .from(companyMembers)
          .where(eq(companyMembers.userId, session.user.id));
        allowed = member?.c === file.ownerCompanyId;
      }
      break;
    }
  }
  if (!allowed) return new Response(session ? "Forbidden" : "Unauthorized", { status: session ? 403 : 401 });

  const [{ data }] = await db.select({ data: storedFiles.data }).from(storedFiles).where(eq(storedFiles.id, id));
  if (!data) return new Response("Not found", { status: 404 });
  const name = file.originalName.replace(/["\\\r\n]/g, "_");
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": file.mimeType,
      "Content-Length": String(data.length),
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": `${file.mimeType === "application/pdf" ? "attachment" : "inline"}; filename="${name}"`,
      "Cache-Control": isPublic ? "public, max-age=31536000, immutable" : "private, no-store",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
