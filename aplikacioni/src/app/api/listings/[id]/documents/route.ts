import { getSession } from "@/lib/auth/session";
import { isSameOrigin, isUuid, json, requestIp } from "@/lib/http";
import { addDocument, ownedListing } from "@/lib/services/listings";
import { rateLimit } from "@/lib/services/rate-limit";
import { storePrivateDocument, validateUpload } from "@/lib/services/storage";
import { documentMetaSchema } from "@/lib/validation";

/** POST multipart/form-data { file, title, docType, visibility } — private document upload. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!isSameOrigin(req)) return json({ ok: false, code: "FORBIDDEN" }, 403);
  const { id } = await ctx.params;
  if (!isUuid(id)) return json({ ok: false, code: "NOT_FOUND" }, 404);
  const s = await getSession();
  if (!s?.company || s.company.role !== "SELLER") return json({ ok: false, code: "FORBIDDEN" }, 403);
  if (!(await ownedListing(id, s.company.id))) return json({ ok: false, code: "FORBIDDEN" }, 403);
  const rl = await rateLimit(`upload:${s.user.id}`, 60, 600);
  if (!rl.ok) return json({ ok: false, code: "RATE_LIMITED" }, 429);
  const form = await req.formData().catch(() => null);
  const meta = documentMetaSchema.safeParse({
    title: form?.get("title"),
    docType: form?.get("docType"),
    visibility: form?.get("visibility"),
  });
  if (!meta.success) return json({ ok: false, code: "INVALID_META" }, 400);
  const file = await validateUpload(form?.get("file") as File | null, "document");
  if ("error" in file) return json({ ok: false, code: "INVALID_FILE" }, 415);
  const stored = await storePrivateDocument(file, { companyId: s.company.id, userId: s.user.id, purpose: "LISTING_DOCUMENT" });
  const r = await addDocument(id, { fileId: stored.id, ...meta.data }, { userId: s.user.id, companyId: s.company.id, ip: requestIp(req) });
  return r.ok ? json({ ok: true, id: r.id }) : json(r, 403);
}
