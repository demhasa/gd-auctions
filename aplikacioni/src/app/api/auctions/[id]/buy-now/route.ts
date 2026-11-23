import { after } from "next/server";
import { getSession } from "@/lib/auth/session";
import { buyNowAuction } from "@/lib/auctions/engine";
import { isSameOrigin, isUuid, json, requestIp } from "@/lib/http";
import { flushEmailOutbox } from "@/lib/services/email";
import { rateLimit } from "@/lib/services/rate-limit";

/** POST /api/auctions/:id/buy-now { idempotencyKey } — ends the auction and reserves the machine. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!isSameOrigin(req)) return json({ ok: false, code: "FORBIDDEN" }, 403);
  const { id } = await ctx.params;
  if (!isUuid(id)) return json({ ok: false, code: "NOT_FOUND" }, 404);
  const session = await getSession();
  if (!session) return json({ ok: false, code: "UNAUTHENTICATED" }, 401);
  if (!session.company) return json({ ok: false, code: "NOT_BUYER" }, 403);
  const rl = await rateLimit(`buy-now:${session.user.id}`, 5, 60);
  if (!rl.ok) return json({ ok: false, code: "RATE_LIMITED" }, 429);
  let key = "";
  try {
    const body = await req.json();
    key = typeof body.idempotencyKey === "string" ? body.idempotencyKey.slice(0, 64) : "";
  } catch {
    /* ignore */
  }
  if (!/^[\w-]{8,64}$/.test(key)) return json({ ok: false, code: "INVALID_AMOUNT" }, 400);
  const result = await buyNowAuction(id, { userId: session.user.id, companyId: session.company.id, ip: requestIp(req) }, key);
  if (result.ok) after(() => flushEmailOutbox());
  return json(result, result.ok ? 200 : 422);
}
