"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { auctions, favorites, machinery, reports, savedSearches, watchedAuctions } from "@/lib/db/schema";
import { requireCompany, requireUser, requireVerifiedCompany } from "@/lib/auth/guards";
import { getI18n } from "@/lib/i18n";
import { parseUserAmount } from "@/lib/money";
import { askSeller } from "@/lib/services/messaging";
import { createPurchaseRequest, withdrawPurchaseRequest } from "@/lib/services/purchases";
import { rateLimit } from "@/lib/services/rate-limit";
import { parseFilters } from "@/lib/services/search";
import { actor, guarded } from "./context";
import type { ActionState } from "./types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const id = (form: FormData, key = "id") => {
  const v = String(form.get(key) ?? "");
  return UUID.test(v) ? v : null;
};
const done = (message?: string): ActionState => ({ ok: true, message, at: Date.now() });

export async function saveSearch(_: ActionState, form: FormData): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireCompany("BUYER");
    const { t } = await getI18n();
    const name = String(form.get("name") ?? "").trim().slice(0, 80);
    if (!name) return { ok: false, error: t.common.errorValidation, at: Date.now() };
    const { filters } = parseFilters(Object.fromEntries(new URLSearchParams(String(form.get("query") ?? ""))));
    const count = await db.$count(savedSearches, eq(savedSearches.userId, s.user.id));
    if (count >= 25) return { ok: false, error: t.common.errorRateLimited, at: Date.now() };
    await db.insert(savedSearches).values({ userId: s.user.id, name, filters });
    revalidatePath("/saved-searches");
    return done(t.market.searchSaved);
  });
}

export async function deleteSavedSearch(_: ActionState, form: FormData): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireUser();
    const sid = id(form);
    if (sid) await db.delete(savedSearches).where(and(eq(savedSearches.id, sid), eq(savedSearches.userId, s.user.id)));
    revalidatePath("/saved-searches");
    return done();
  });
}

export async function toggleSavedSearchNotify(_: ActionState, form: FormData): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireUser();
    const sid = id(form);
    if (!sid) return done();
    const [row] = await db.select().from(savedSearches).where(and(eq(savedSearches.id, sid), eq(savedSearches.userId, s.user.id)));
    if (row) await db.update(savedSearches).set({ notify: !row.notify }).where(eq(savedSearches.id, sid));
    revalidatePath("/saved-searches");
    return done();
  });
}

export async function toggleFavorite(_: ActionState, form: FormData): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireUser();
    const mid = id(form);
    if (!mid) return done();
    const [m] = await db.select({ id: machinery.id }).from(machinery).where(eq(machinery.id, mid));
    if (!m) return done();
    const existing = await db
      .select()
      .from(favorites)
      .where(and(eq(favorites.userId, s.user.id), eq(favorites.machineryId, mid)));
    if (existing.length) await db.delete(favorites).where(and(eq(favorites.userId, s.user.id), eq(favorites.machineryId, mid)));
    else await db.insert(favorites).values({ userId: s.user.id, machineryId: mid });
    revalidatePath(`/machines/${mid}`);
    revalidatePath("/buyer/favorites");
    return done();
  });
}

export async function toggleWatch(_: ActionState, form: FormData): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireUser();
    const aid = id(form);
    if (!aid) return done();
    const [a] = await db.select({ id: auctions.id, machineryId: auctions.machineryId }).from(auctions).where(eq(auctions.id, aid));
    if (!a) return done();
    const where = and(eq(watchedAuctions.userId, s.user.id), eq(watchedAuctions.auctionId, aid));
    const existing = await db.select().from(watchedAuctions).where(where);
    if (existing.length) await db.delete(watchedAuctions).where(where);
    else await db.insert(watchedAuctions).values({ userId: s.user.id, auctionId: aid });
    revalidatePath(`/machines/${a.machineryId}`);
    revalidatePath("/buyer/watchlist");
    return done();
  });
}

export async function reportListing(_: ActionState, form: FormData): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireUser();
    const { t } = await getI18n();
    const mid = id(form);
    const reason = String(form.get("reason") ?? "").trim().slice(0, 1000);
    if (!mid || reason.length < 5) return { ok: false, error: t.common.errorValidation, at: Date.now() };
    const rl = await rateLimit(`report:${s.user.id}`, 10, 3600);
    if (!rl.ok) return { ok: false, error: t.common.errorRateLimited, at: Date.now() };
    await db.insert(reports).values({
      reporterUserId: s.user.id,
      reporterCompanyId: s.company?.id ?? null,
      targetType: "LISTING",
      targetId: mid,
      reason,
    });
    return done(t.machine.reportSent);
  });
}

export async function askSellerAction(_: ActionState, form: FormData): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireCompany();
    const { t } = await getI18n();
    const mid = id(form);
    const body = String(form.get("body") ?? "").trim();
    if (!mid || body.length < 2) return { ok: false, error: t.common.errorValidation, at: Date.now() };
    if (body.length > 4000) return { ok: false, error: t.messages.tooLong, at: Date.now() };
    const r = await askSeller(mid, String(form.get("topic") ?? "GENERAL"), body, await actor(s));
    if (!r.ok) return { ok: false, error: r.code === "RATE_LIMITED" ? t.common.errorRateLimited : t.common.errorForbidden, at: Date.now() };
    revalidatePath("/messages");
    return done(t.machine.askSent);
  });
}

export async function purchaseRequestAction(_: ActionState, form: FormData): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireVerifiedCompany("BUYER");
    const { t } = await getI18n();
    const mid = id(form);
    if (!mid) return { ok: false, error: t.common.errorValidation, at: Date.now() };
    const kind = form.get("kind") === "OFFER" ? "OFFER" : "BUY_NOW";
    const offerCents = kind === "OFFER" ? parseUserAmount(String(form.get("offer") ?? "")) : null;
    if (kind === "OFFER" && offerCents === null) return { ok: false, error: t.auction.errors.INVALID_AMOUNT, at: Date.now() };
    const message = String(form.get("message") ?? "").trim().slice(0, 2000) || null;
    const r = await createPurchaseRequest({ machineryId: mid, kind, offerCents, message }, await actor(s));
    if (!r.ok) {
      const map: Record<string, string> = {
        ...t.purchase.errors,
        SELF_PURCHASE: t.auction.errors.SELF_BID,
        FORBIDDEN: t.common.errorForbidden,
      };
      return { ok: false, error: map[r.code] ?? t.common.errorGeneric, at: Date.now() };
    }
    revalidatePath(`/machines/${mid}`);
    revalidatePath("/buyer/purchases");
    return done(t.purchase.sent);
  });
}

export async function withdrawRequestAction(_: ActionState, form: FormData): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireCompany("BUYER");
    const { t } = await getI18n();
    const rid = id(form);
    if (!rid) return done();
    const r = await withdrawPurchaseRequest(rid, await actor(s));
    if (!r.ok) return { ok: false, error: t.purchase.errors.INVALID_STATE, at: Date.now() };
    revalidatePath("/buyer/purchases");
    return done();
  });
}
