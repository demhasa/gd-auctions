"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { inspections, machinery, machineryCategories, reports, suspiciousActivity, users } from "@/lib/db/schema";
import { requireAdmin } from "@/lib/auth/guards";
import { clientIp } from "@/lib/auth/session";
import { getI18n } from "@/lib/i18n";
import { closeExpiredAuctions } from "@/lib/auctions/engine";
import { audit } from "@/lib/services/audit";
import { decideVerification, setCompanySuspended, slugify } from "@/lib/services/companies";
import { flushEmailOutbox } from "@/lib/services/email";
import { updateSettings, type PlatformConfig } from "@/lib/services/settings";
import { CATEGORY_DEFINITIONS } from "@/lib/categories";
import { guarded } from "./context";
import type { ActionState } from "./types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const idOf = (form: FormData, key = "id") => {
  const v = String(form.get(key) ?? "");
  return UUID.test(v) ? v : null;
};
const ok = (message?: string): ActionState => ({ ok: true, message, at: Date.now() });
const bad = async (): Promise<ActionState> => {
  const { t } = await getI18n();
  return { ok: false, error: t.common.errorValidation, at: Date.now() };
};

export async function verificationDecisionAction(_: ActionState, form: FormData): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireAdmin();
    const id = idOf(form);
    const decision = form.get("decision") === "APPROVE" ? "APPROVE" : "REJECT";
    const note = String(form.get("note") ?? "").trim().slice(0, 1000) || null;
    if (!id || (decision === "REJECT" && !note)) return bad();
    const r = await decideVerification(id, decision, note, s.user.id, await clientIp());
    if (!r.ok) return bad();
    after(() => flushEmailOutbox());
    revalidatePath("/admin", "layout");
    return ok();
  });
}

export async function suspendCompanyAction(_: ActionState, form: FormData): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireAdmin();
    const id = idOf(form);
    if (!id) return bad();
    await setCompanySuspended(id, form.get("suspend") === "1", s.user.id, await clientIp());
    revalidatePath("/admin", "layout");
    return ok();
  });
}

export async function removeListingAction(_: ActionState, form: FormData): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireAdmin();
    const id = idOf(form);
    const reason = String(form.get("reason") ?? "").trim().slice(0, 500);
    if (!id || reason.length < 3) return bad();
    await db.transaction(async (tx) => {
      await tx.update(machinery).set({ status: "REMOVED", removedReason: reason }).where(eq(machinery.id, id));
      // A removed listing's live auction is cancelled (bids remain stored, immutably).
      await tx.execute(sql`update auctions set status = 'CANCELLED' where machinery_id = ${id} and status = 'ACTIVE'`);
    });
    await audit({ actorUserId: s.user.id, action: "admin.listing_removed", entityType: "machinery", entityId: id, metadata: { reason }, ip: await clientIp() });
    revalidatePath("/admin/listings");
    revalidatePath(`/machines/${id}`);
    return ok();
  });
}

export async function restoreListingAction(_: ActionState, form: FormData): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireAdmin();
    const id = idOf(form);
    if (!id) return bad();
    // Restored listings go back to the seller as WITHDRAWN; the seller decides whether to republish.
    await db.update(machinery).set({ status: "WITHDRAWN", removedReason: null }).where(eq(machinery.id, id));
    await audit({ actorUserId: s.user.id, action: "admin.listing_restored", entityType: "machinery", entityId: id, ip: await clientIp() });
    revalidatePath("/admin/listings");
    return ok();
  });
}

export async function confirmInspectionAction(_: ActionState, form: FormData): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireAdmin();
    const id = idOf(form);
    if (!id) return bad();
    const confirm = form.get("confirm") === "1";
    const [insp] = await db.select().from(inspections).where(eq(inspections.id, id));
    if (!insp || insp.source !== "INDEPENDENT") return bad();
    await db
      .update(inspections)
      .set(confirm ? { platformConfirmedAt: new Date(), platformConfirmedBy: s.user.id } : { platformConfirmedAt: null, platformConfirmedBy: null })
      .where(eq(inspections.id, id));
    await audit({ actorUserId: s.user.id, action: confirm ? "admin.inspection_confirmed" : "admin.inspection_unconfirmed", entityType: "inspection", entityId: id, ip: await clientIp() });
    revalidatePath("/admin/listings");
    revalidatePath(`/machines/${insp.machineryId}`);
    return ok();
  });
}

export async function reviewFlagAction(_: ActionState, form: FormData): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireAdmin();
    const id = idOf(form);
    if (!id) return bad();
    const status = form.get("status") === "CONFIRMED" ? "CONFIRMED" : "DISMISSED";
    const note = String(form.get("note") ?? "").trim().slice(0, 1000) || null;
    await db.update(suspiciousActivity).set({ status, reviewNote: note, reviewedBy: s.user.id, reviewedAt: new Date() }).where(eq(suspiciousActivity.id, id));
    await audit({ actorUserId: s.user.id, action: `admin.flag_${status.toLowerCase()}`, entityType: "suspicious_activity", entityId: id, metadata: { note }, ip: await clientIp() });
    revalidatePath("/admin", "layout");
    return ok();
  });
}

export async function resolveReportAction(_: ActionState, form: FormData): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireAdmin();
    const id = idOf(form);
    if (!id) return bad();
    const status = form.get("status") === "RESOLVED" ? "RESOLVED" : "DISMISSED";
    const note = String(form.get("note") ?? "").trim().slice(0, 1000) || null;
    await db.update(reports).set({ status, resolutionNote: note, resolvedBy: s.user.id, resolvedAt: new Date() }).where(eq(reports.id, id));
    await audit({ actorUserId: s.user.id, action: `admin.report_${status.toLowerCase()}`, entityType: "report", entityId: id, ip: await clientIp() });
    revalidatePath("/admin", "layout");
    return ok();
  });
}

export async function saveSettingsAction(_: ActionState, form: FormData): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireAdmin();
    const { t } = await getI18n();
    const num = (k: string, min: number, max: number) => {
      const n = Number(form.get(k));
      return Number.isInteger(n) && n >= min && n <= max ? n : null;
    };
    const patch: Partial<PlatformConfig> = {
      antiSnipeEnabled: form.get("antiSnipeEnabled") === "on",
      allowUnverifiedBrowse: form.get("allowUnverifiedBrowse") === "on",
      publicCatalog: form.get("publicCatalog") === "on",
    };
    const fields: [keyof PlatformConfig, number, number][] = [
      ["antiSnipeWindowSec", 0, 3600],
      ["antiSnipeExtensionSec", 0, 3600],
      ["maxImagesPerListing", 1, 50],
      ["bidRateLimitPerMinute", 1, 120],
      ["endingSoonMinutes", 5, 1440],
    ];
    for (const [key, min, max] of fields) {
      const v = num(key, min, max);
      if (v === null) return { ok: false, error: t.common.errorValidation, at: Date.now() };
      (patch as Record<string, number>)[key] = v;
    }
    await updateSettings(patch, s.user.id);
    await audit({ actorUserId: s.user.id, action: "admin.settings_updated", entityType: "platform_settings", metadata: patch, ip: await clientIp() });
    return ok(t.admin.settingsSaved);
  });
}

export async function addCategoryAction(_: ActionState, form: FormData): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireAdmin();
    const nameEn = String(form.get("nameEn") ?? "").trim().slice(0, 80);
    const nameDe = String(form.get("nameDe") ?? "").trim().slice(0, 80);
    const usageUnit = form.get("usageUnit") === "KILOMETERS" ? "KILOMETERS" : "HOURS";
    const template = String(form.get("template") ?? "other");
    if (nameEn.length < 2 || nameDe.length < 2) return bad();
    const schema = CATEGORY_DEFINITIONS.find((c) => c.slug === template)?.attributeSchema ?? CATEGORY_DEFINITIONS.at(-1)!.attributeSchema;
    try {
      await db.insert(machineryCategories).values({ slug: slugify(nameEn), nameEn, nameDe, usageUnit, attributeSchema: schema, sortOrder: 100 });
    } catch {
      return bad();
    }
    await audit({ actorUserId: s.user.id, action: "admin.category_added", entityType: "category", metadata: { nameEn }, ip: await clientIp() });
    revalidatePath("/admin/categories");
    return ok();
  });
}

export async function toggleCategoryAction(_: ActionState, form: FormData): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireAdmin();
    const id = idOf(form);
    if (!id) return bad();
    const [c] = await db.select().from(machineryCategories).where(eq(machineryCategories.id, id));
    if (!c) return bad();
    await db.update(machineryCategories).set({ isActive: !c.isActive }).where(eq(machineryCategories.id, id));
    await audit({ actorUserId: s.user.id, action: "admin.category_toggled", entityType: "category", entityId: id, ip: await clientIp() });
    revalidatePath("/admin/categories");
    return ok();
  });
}

export async function suspendUserAction(_: ActionState, form: FormData): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireAdmin();
    const id = idOf(form);
    if (!id || id === s.user.id) return bad();
    const status = form.get("suspend") === "1" ? "SUSPENDED" : "ACTIVE";
    await db.update(users).set({ status }).where(eq(users.id, id));
    await audit({ actorUserId: s.user.id, action: `admin.user_${status.toLowerCase()}`, entityType: "user", entityId: id, ip: await clientIp() });
    revalidatePath("/admin", "layout");
    return ok();
  });
}

export async function closeExpiredAction(): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireAdmin();
    const { t } = await getI18n();
    const n = await closeExpiredAuctions();
    await audit({ actorUserId: s.user.id, action: "admin.close_expired", entityType: "auction", metadata: { closed: n } });
    after(() => flushEmailOutbox());
    revalidatePath("/admin");
    return ok(t.admin.closedCount.replace("{count}", String(n)));
  });
}
