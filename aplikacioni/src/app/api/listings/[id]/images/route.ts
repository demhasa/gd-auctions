import { getSession } from "@/lib/auth/session";
import { isSameOrigin, isUuid, json } from "@/lib/http";
import { addImage, ownedListing } from "@/lib/services/listings";
import { rateLimit } from "@/lib/services/rate-limit";
import { storePublicImage, validateUpload } from "@/lib/services/storage";
import { requestIp } from "@/lib/http";

/** POST multipart/form-data { file } — adds one photo to a listing owned by the caller's company. */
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
  const file = await validateUpload(form?.get("file") as File | null, "image");
  if ("error" in file) return json({ ok: false, code: "INVALID_FILE" }, 415);
  const width = Number(form?.get("width")) || undefined;
  const height = Number(form?.get("height")) || undefined;
  const stored = await storePublicImage(file, { companyId: s.company.id, userId: s.user.id, purpose: "LISTING_IMAGE" });
  const r = await addImage(id, { fileId: stored.id, url: stored.url, width, height }, { userId: s.user.id, companyId: s.company.id, ip: requestIp(req) });
  if (!r.ok) return json(r, r.code === "TOO_MANY_PHOTOS" ? 409 : 403);
  return json({ ok: true, id: r.id, url: stored.url });
}
