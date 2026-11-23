import { getSession } from "@/lib/auth/session";
import { getAuctionState } from "@/lib/auctions/engine";
import { browseBlock } from "@/lib/access";
import { isUuid, json } from "@/lib/http";

/** Live auction state for polling. Never cached: prices must always come from the server. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!isUuid(id)) return json({ error: "NOT_FOUND" }, 404);
  const session = await getSession();
  if (await browseBlock(session)) return json({ error: "FORBIDDEN" }, 403);
  const state = await getAuctionState(id, {
    userId: session?.user.id ?? null,
    companyId: session?.company?.id ?? null,
    isAdmin: session?.user.platformRole === "ADMIN",
  });
  if (!state) return json({ error: "NOT_FOUND" }, 404);
  return json(state);
}
