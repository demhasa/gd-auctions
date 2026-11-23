"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { and, eq, isNull, ne } from "drizzle-orm";
import { db } from "@/lib/db";
import { companies, notificationPreferences, notifications, NOTIFICATION_TYPES, sessions, users } from "@/lib/db/schema";
import { requireCompany, requireUser } from "@/lib/auth/guards";
import { getI18n } from "@/lib/i18n";
import { changePassword, submitVerification } from "@/lib/services/companies";
import { flushEmailOutbox } from "@/lib/services/email";
import { sendMessage, shareContact } from "@/lib/services/messaging";
import { storePrivateDocument, validateUpload } from "@/lib/services/storage";
import { audit } from "@/lib/services/audit";
import { checkDuplicateCompany } from "@/lib/services/fraud";
import { companyProfileSchema, companySchema, formObject } from "@/lib/validation";
import { clientIp } from "@/lib/auth/session";
import { actor, guarded } from "./context";
import type { ActionState } from "./types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ok = (message?: string): ActionState => ({ ok: true, message, at: Date.now() });

/* ───────── messages ───────── */

export async function sendMessageAction(_: ActionState, form: FormData): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireCompany();
    const { t } = await getI18n();
    const id = String(form.get("conversationId") ?? "");
    const body = String(form.get("body") ?? "").trim();
    if (!UUID.test(id) || !body) return { ok: false, error: t.common.errorValidation, at: Date.now() };
    if (body.length > 4000) return { ok: false, error: t.messages.tooLong, at: Date.now() };
    const r = await sendMessage(id, body, await actor(s));
    if (!r.ok) return { ok: false, error: r.code === "RATE_LIMITED" ? t.common.errorRateLimited : t.common.errorForbidden, at: Date.now() };
    after(() => flushEmailOutbox());
    revalidatePath(`/messages/${id}`);
    return ok();
  });
}

export async function shareContactAction(_: ActionState, form: FormData): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireCompany("SELLER");
    const { t } = await getI18n();
    const id = String(form.get("conversationId") ?? "");
    if (!UUID.test(id)) return { ok: false, error: t.common.errorForbidden, at: Date.now() };
    const r = await shareContact(id, await actor(s));
    if (!r.ok) return { ok: false, error: t.common.errorForbidden, at: Date.now() };
    revalidatePath(`/messages/${id}`);
    return ok(t.messages.contactShared);
  });
}

/* ───────── notifications ───────── */

export async function markAllReadAction(): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireUser();
    await db.update(notifications).set({ readAt: new Date() }).where(and(eq(notifications.userId, s.user.id), isNull(notifications.readAt)));
    revalidatePath("/", "layout");
    return ok();
  });
}

export async function savePreferencesAction(_: ActionState, form: FormData): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireUser();
    const { t } = await getI18n();
    for (const type of NOTIFICATION_TYPES) {
      const inApp = form.get(`inApp:${type}`) === "on";
      const email = form.get(`email:${type}`) === "on";
      await db
        .insert(notificationPreferences)
        .values({ userId: s.user.id, type, inApp, email })
        .onConflictDoUpdate({ target: [notificationPreferences.userId, notificationPreferences.type], set: { inApp, email } });
    }
    return ok(t.common.saved);
  });
}

/* ───────── company & verification ───────── */

export async function updateCompanyProfileAction(_: ActionState, form: FormData): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireCompany();
    const { t } = await getI18n();
    const parsed = companyProfileSchema.safeParse(formObject(form));
    if (!parsed.success) return { ok: false, error: t.common.errorValidation, at: Date.now() };
    await db.update(companies).set(parsed.data).where(eq(companies.id, s.company.id));
    // Legal details may only be edited while the company is not (yet) verified.
    if (s.company.verificationStatus !== "VERIFIED" && s.company.verificationStatus !== "PENDING_REVIEW" && form.get("legal") === "1") {
      const legal = companySchema.safeParse(formObject(form));
      if (!legal.success) return { ok: false, error: t.common.errorValidation, at: Date.now() };
      await db.update(companies).set(legal.data).where(eq(companies.id, s.company.id));
      await checkDuplicateCompany(s.company.id, legal.data.vatId, legal.data.legalName, legal.data.postalCode);
    }
    await audit({ actorUserId: s.user.id, actorCompanyId: s.company.id, action: "company.updated", entityType: "company", entityId: s.company.id, ip: await clientIp() });
    revalidatePath("/company");
    return ok(t.company.updated);
  });
}

export async function submitVerificationAction(_: ActionState, form: FormData): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireCompany();
    const { t } = await getI18n();
    const docs: { fileId: string; docType: string }[] = [];
    for (const [i, entry] of form.getAll("document").entries()) {
      if (typeof entry === "string" || entry.size === 0) continue;
      const file = await validateUpload(entry, "document");
      if ("error" in file) return { ok: false, error: t.listingForm.errors.INVALID_FILE, at: Date.now() };
      const stored = await storePrivateDocument(file, { companyId: s.company.id, userId: s.user.id, purpose: "VERIFICATION_DOCUMENT" });
      const type = String(form.getAll("docType")[i] ?? "OTHER");
      docs.push({ fileId: stored.id, docType: ["TRADE_REGISTER", "BUSINESS_REGISTRATION", "VAT_CERTIFICATE", "OTHER"].includes(type) ? type : "OTHER" });
      if (docs.length >= 5) break;
    }
    const note = String(form.get("note") ?? "").trim().slice(0, 1000) || null;
    const r = await submitVerification(s.company.id, s.user.id, note, docs, await clientIp());
    if (!r.ok) return { ok: false, error: t.common.errorForbidden, at: Date.now() };
    revalidatePath("/verification");
    revalidatePath("/", "layout");
    return ok(t.verification.submitted);
  });
}

/* ───────── user settings ───────── */

export async function updateProfileAction(_: ActionState, form: FormData): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireUser();
    const { t } = await getI18n();
    const fullName = String(form.get("fullName") ?? "").trim().slice(0, 120);
    const phone = String(form.get("phone") ?? "").trim().slice(0, 40) || null;
    if (fullName.length < 3) return { ok: false, error: t.common.errorValidation, at: Date.now() };
    await db.update(users).set({ fullName, phone }).where(eq(users.id, s.user.id));
    revalidatePath("/", "layout");
    return ok(t.common.saved);
  });
}

export async function changePasswordAction(_: ActionState, form: FormData): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireUser();
    const { t } = await getI18n();
    if (s.user.isDemo) return { ok: false, error: t.settings.demoLocked, at: Date.now() };
    const next = String(form.get("newPassword") ?? "");
    if (next.length < 10 || next.length > 200) return { ok: false, error: t.auth.passwordHelp, at: Date.now() };
    const r = await changePassword(s.user.id, String(form.get("currentPassword") ?? ""), next, s.sessionId);
    if (!r.ok) return { ok: false, error: r.code === "DEMO" ? t.settings.demoLocked : t.settings.wrongPassword, at: Date.now() };
    return ok(t.settings.passwordChanged);
  });
}

export async function signOutOthersAction(): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireUser();
    const { t } = await getI18n();
    await db.delete(sessions).where(and(eq(sessions.userId, s.user.id), ne(sessions.id, s.sessionId)));
    return ok(t.settings.sessionsDone);
  });
}
