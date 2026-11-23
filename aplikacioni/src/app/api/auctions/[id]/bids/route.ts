import { after } from "next/server";
import { getSession } from "@/lib/auth/session";
import { placeBid } from "@/lib/auctions/engine";
import { isSameOrigin, isUuid, json, requestIp } from "@/lib/http";
import { parseUserAmount } from "@/lib/money";
import { flushEmailOutbox } from "@/lib/services/email";
import { checkBidPatterns, recordBidRejection } from "@/lib/services/fraud";
import { rateLimit } from "@/lib/services/rate-limit";
import { getSettings } from "@/lib/services/settings";
import { db } from "@/lib/db";
import { auctions } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

const STATUS: Record<string, number> = {
  NOT_FOUND: 404,
  UNAUTHENTICATED: 401,
  RATE_LIMITED: 429,
  CONFIRM_HIGH_BID: 409,
};

/**
 * POST /api/auctions/:id/bids  { amount: "49000", idempotencyKey: "uuid", confirmHigh?: boolean }
 * A bid is only confirmed to the user after this endpoint returns 200 — never optimistically.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!isSameOrigin(req)) return json({ ok: false, code: "FORBIDDEN" }, 403);
  const { id } = await ctx.params;
  if (!isUuid(id)) return json({ ok: false, code: "NOT_FOUND" }, 404);
  const session = await getSession();
  if (!session) return json({ ok: false, code: "UNAUTHENTICATED" }, 401);
  if (!session.company) return json({ ok: false, code: "NOT_BUYER" }, 403);
  const ip = requestIp(req);

  let body: { amount?: unknown; idempotencyKey?: unknown; confirmHigh?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ ok: false, code: "INVALID_AMOUNT" }, 400);
  }
  const key = typeof body.idempotencyKey === "string" && /^[\w-]{8,64}$/.test(body.idempotencyKey) ? body.idempotencyKey : null;
  if (!key) return json({ ok: false, code: "INVALID_AMOUNT" }, 400);
  const amountCents = typeof body.amount === "string" || typeof body.amount === "number" ? parseUserAmount(String(body.amount)) : null;

  const { bidRateLimitPerMinute } = await getSettings();
  const rl = await rateLimit(`bid:${session.user.id}`, bidRateLimitPerMinute, 60);
  if (!rl.ok) {
    after(() => recordBidRejection({ auctionId: id, companyId: session.company!.id, userId: session.user.id, amount: null, reason: "RATE_LIMITED", ip }));
    return json({ ok: false, code: "RATE_LIMITED" }, 429);
  }

  const result = await placeBid(
    { auctionId: id, amountCents, idempotencyKey: key, confirmedHigh: body.confirmHigh === true },
    { userId: session.user.id, companyId: session.company.id, ip },
  );

  if (!result.ok) {
    if (result.code !== "CONFIRM_HIGH_BID") {
      after(() =>
        recordBidRejection({
          auctionId: id,
          companyId: session.company!.id,
          userId: session.user.id,
          amount: amountCents === null ? null : (amountCents / 100).toFixed(2),
          reason: result.code,
          ip,
        }),
      );
    }
    return json(result, STATUS[result.code] ?? 422);
  }

  if (!result.duplicate) {
    after(async () => {
      const [a] = await db.select({ sellerCompanyId: auctions.sellerCompanyId }).from(auctions).where(eq(auctions.id, id));
      await checkBidPatterns({ auctionId: id, sellerCompanyId: a.sellerCompanyId, companyId: session.company!.id, userId: session.user.id, ip });
      await flushEmailOutbox();
    });
  }
  return json(result);
}
