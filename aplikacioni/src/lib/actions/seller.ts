"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { requireCompany } from "@/lib/auth/guards";
import { getI18n } from "@/lib/i18n";
import { decideAuctionOutcome } from "@/lib/auctions/engine";
import { flushEmailOutbox } from "@/lib/services/email";
import { flag } from "@/lib/services/fraud";
import {
  cancelAuctionWithBids,
  createDraft,
  deleteDocument,
  deleteImage,
  moveImage,
  ownedListing,
  publishListing,
  saveAttributes,
  saveInspection,
  saveSaleSettings,
  setMainImage,
  updateBasics,
  updateImageCaption,
  withdrawListing,
  type ListingError,
} from "@/lib/services/listings";
import { markSold, releaseReservation, respondToPurchaseRequest } from "@/lib/services/purchases";
import { storePrivateDocument, validateUpload } from "@/lib/services/storage";
import { formObject, inspectionSchema, listingBasicsSchema, saleSettingsSchema, zodErrors } from "@/lib/validation";
import { INSPECTION_SECTIONS } from "@/lib/db/schema";
import { actor, guarded } from "./context";
import type { ActionState } from "./types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const idOf = (form: FormData, key = "id") => {
  const v = String(form.get(key) ?? "");
  return UUID.test(v) ? v : null;
};

async function fail(code: ListingError | string): Promise<ActionState> {
  const { t } = await getI18n();
  const map: Record<string, string> = { ...t.listingForm.errors, FORBIDDEN: t.common.errorForbidden, NOT_FOUND: t.common.errorForbidden };
  return { ok: false, error: map[code] ?? t.common.errorGeneric, at: Date.now() };
}

function refresh(id: string) {
  revalidatePath(`/seller/listings/${id}`);
  revalidatePath(`/seller/listings/${id}/edit`);
  revalidatePath(`/machines/${id}`);
  revalidatePath("/seller");
}

/* ───────── listing basics ───────── */

export async function createListingAction(_: ActionState, form: FormData): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireCompany("SELLER");
    const { t } = await getI18n();
    const parsed = listingBasicsSchema.safeParse(formObject(form));
    if (!parsed.success) return { ok: false, error: t.common.errorValidation, fieldErrors: localize(zodErrors(parsed.error), t.common.errorValidation), at: Date.now() };
    const r = await createDraft(parsed.data, await actor(s));
    if (!r.ok) return fail(r.code);
    redirect(`/seller/listings/${r.id}/edit?step=specs`);
  });
}

export async function updateBasicsAction(_: ActionState, form: FormData): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireCompany("SELLER");
    const { t } = await getI18n();
    const id = idOf(form);
    if (!id) return fail("FORBIDDEN");
    const parsed = listingBasicsSchema.safeParse(formObject(form));
    if (!parsed.success) return { ok: false, error: t.common.errorValidation, fieldErrors: localize(zodErrors(parsed.error), t.common.errorValidation), at: Date.now() };
    const r = await updateBasics(id, parsed.data, await actor(s));
    if (!r.ok) return fail(r.code);
    refresh(id);
    return { ok: true, message: t.common.saved, at: Date.now() };
  });
}

function localize(errors: Record<string, string>, msg: string) {
  return Object.fromEntries(Object.keys(errors).map((k) => [k, msg]));
}

export async function saveAttributesAction(_: ActionState, form: FormData): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireCompany("SELLER");
    const { t } = await getI18n();
    const id = idOf(form);
    if (!id) return fail("FORBIDDEN");
    const values: Record<string, string> = {};
    for (const [k, v] of form.entries()) if (k.startsWith("attr:") && typeof v === "string") values[k.slice(5)] = v;
    const r = await saveAttributes(id, values, await actor(s));
    if (!r.ok) return fail(r.code);
    refresh(id);
    return { ok: true, message: t.common.saved, at: Date.now() };
  });
}

export async function saveSaleAction(_: ActionState, form: FormData): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireCompany("SELLER");
    const { t } = await getI18n();
    const id = idOf(form);
    if (!id) return fail("FORBIDDEN");
    const parsed = saleSettingsSchema.safeParse(formObject(form));
    if (!parsed.success) return { ok: false, error: t.listingForm.errors.PRICE_REQUIRED, at: Date.now() };
    const r = await saveSaleSettings(id, parsed.data, await actor(s));
    if (!r.ok) return fail(r.code);
    refresh(id);
    return { ok: true, message: t.common.saved, at: Date.now() };
  });
}

export async function publishAction(_: ActionState, form: FormData): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireCompany("SELLER");
    const id = idOf(form);
    if (!id) return fail("FORBIDDEN");
    const r = await publishListing(id, await actor(s));
    if (!r.ok) return fail(r.code);
    after(() => flushEmailOutbox());
    refresh(id);
    revalidatePath("/marketplace");
    redirect(`/seller/listings/${id}?published=1`);
  });
}

export async function withdrawAction(_: ActionState, form: FormData): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireCompany("SELLER");
    const id = idOf(form);
    if (!id) return fail("FORBIDDEN");
    const r = await withdrawListing(id, await actor(s));
    if (!r.ok) return fail(r.code);
    refresh(id);
    return { ok: true, at: Date.now() };
  });
}

export async function cancelAuctionAction(_: ActionState, form: FormData): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireCompany("SELLER");
    const { t } = await getI18n();
    const id = idOf(form);
    const reason = String(form.get("reason") ?? "").trim();
    if (!id) return fail("FORBIDDEN");
    if (reason.length < 5) return { ok: false, error: t.common.errorValidation, at: Date.now() };
    const r = await cancelAuctionWithBids(id, reason, await actor(s));
    if (!r.ok) return fail(r.code);
    after(() => flushEmailOutbox());
    refresh(id);
    return { ok: true, at: Date.now() };
  });
}

/* ───────── images & documents ───────── */

export async function imageAction(_: ActionState, form: FormData): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireCompany("SELLER");
    const a = await actor(s);
    const imageId = idOf(form, "imageId");
    const listingId = idOf(form);
    if (!imageId || !listingId) return fail("FORBIDDEN");
    const op = String(form.get("op"));
    const r =
      op === "main"
        ? await setMainImage(imageId, a)
        : op === "left"
          ? await moveImage(imageId, -1, a)
          : op === "right"
            ? await moveImage(imageId, 1, a)
            : op === "delete"
              ? await deleteImage(imageId, a)
              : op === "caption"
                ? await updateImageCaption(imageId, String(form.get("caption") ?? ""), a)
                : ({ ok: false, code: "INVALID_STATE" } as const);
    if (!r.ok) return fail(r.code);
    refresh(listingId);
    return { ok: true, at: Date.now() };
  });
}

export async function deleteDocumentAction(_: ActionState, form: FormData): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireCompany("SELLER");
    const docId = idOf(form, "documentId");
    const listingId = idOf(form);
    if (!docId || !listingId) return fail("FORBIDDEN");
    const r = await deleteDocument(docId, await actor(s));
    if (!r.ok) return fail(r.code);
    refresh(listingId);
    return { ok: true, at: Date.now() };
  });
}

/* ───────── inspection ───────── */

export async function saveInspectionAction(_: ActionState, form: FormData): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireCompany("SELLER");
    const { t } = await getI18n();
    const id = idOf(form);
    if (!id || !(await ownedListing(id, s.company.id))) return fail("FORBIDDEN");
    const raw = formObject(form);
    const items = INSPECTION_SECTIONS.filter((sec) => raw[`rating:${sec}`] && raw[`rating:${sec}`] !== "SKIP").map((sec) => ({
      section: sec,
      rating: raw[`rating:${sec}`],
      notes: raw[`notes:${sec}`] ?? "",
    }));
    const parsed = inspectionSchema.safeParse({ ...raw, items });
    if (!parsed.success) {
      return { ok: false, error: t.common.errorValidation, fieldErrors: localize(zodErrors(parsed.error), t.common.errorValidation), at: Date.now() };
    }
    let pdfFileId: string | null | undefined = undefined;
    const pdf = form.get("pdf");
    if (pdf && typeof pdf !== "string" && pdf.size > 0) {
      const file = await validateUpload(pdf, "document");
      if ("error" in file || file.mime !== "application/pdf") return fail("INVALID_FILE");
      pdfFileId = (await storePrivateDocument(file, { companyId: s.company.id, userId: s.user.id, purpose: "INSPECTION_PDF" })).id;
    }
    if (raw.removePdf === "1") pdfFileId = null;
    const r = await saveInspection(id, { ...parsed.data, items: parsed.data.items.map((i) => ({ ...i, notes: i.notes })), pdfFileId }, await actor(s));
    if (!r.ok) return fail(r.code);
    refresh(id);
    revalidatePath(`/machines/${id}/inspection`);
    return { ok: true, message: t.common.saved, at: Date.now() };
  });
}

/* ───────── outcomes & sales ───────── */

export async function decideOutcomeAction(_: ActionState, form: FormData): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireCompany("SELLER");
    const { t } = await getI18n();
    const auctionId = idOf(form, "auctionId");
    const listingId = idOf(form);
    if (!auctionId || !listingId) return fail("FORBIDDEN");
    const decision = form.get("decision") === "ACCEPT" ? "ACCEPT" : "DECLINE";
    const r = await decideAuctionOutcome(auctionId, decision, await actor(s));
    if (!r.ok) return fail(r.code === "FORBIDDEN" ? "FORBIDDEN" : "INVALID_STATE");
    if (decision === "DECLINE" && "outcome" in r && r.outcome === "RESERVE_MET") {
      await flag({
        rule: "DECLINED_RESERVE_MET",
        severity: "LOW",
        companyId: s.company.id,
        userId: s.user.id,
        entityType: "auction",
        entityId: auctionId,
        dedupeKey: `declined-reserve-met:${auctionId}`,
      });
    }
    after(() => flushEmailOutbox());
    refresh(listingId);
    return { ok: true, message: decision === "ACCEPT" ? t.manage.accepted : t.manage.declined, at: Date.now() };
  });
}

export async function respondRequestAction(_: ActionState, form: FormData): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireCompany("SELLER");
    const { t } = await getI18n();
    const requestId = idOf(form, "requestId");
    if (!requestId) return fail("FORBIDDEN");
    const op = String(form.get("op"));
    const action = op === "ACCEPT" ? "ACCEPT" : op === "REJECT" ? "REJECT" : "REQUEST_INFO";
    const note = String(form.get("note") ?? "").trim().slice(0, 1000) || null;
    const r = await respondToPurchaseRequest(requestId, action, note, await actor(s));
    if (!r.ok) {
      const map: Record<string, string> = { ...t.purchase.errors, FORBIDDEN: t.common.errorForbidden, SELF_PURCHASE: t.common.errorForbidden };
      return { ok: false, error: map[r.code] ?? t.common.errorGeneric, at: Date.now() };
    }
    after(() => flushEmailOutbox());
    revalidatePath("/seller/requests");
    revalidatePath("/seller");
    const listingId = idOf(form);
    if (listingId) refresh(listingId);
    return { ok: true, message: t.common.saved, at: Date.now() };
  });
}

export async function releaseReservationAction(_: ActionState, form: FormData): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireCompany("SELLER");
    const id = idOf(form);
    if (!id) return fail("FORBIDDEN");
    const r = await releaseReservation(id, await actor(s));
    if (!r.ok) return fail(r.code);
    refresh(id);
    return { ok: true, at: Date.now() };
  });
}

export async function markSoldAction(_: ActionState, form: FormData): Promise<ActionState> {
  return guarded(async () => {
    const s = await requireCompany("SELLER");
    const id = idOf(form);
    if (!id) return fail("FORBIDDEN");
    const r = await markSold(id, await actor(s), form.get("outside") === "1");
    if (!r.ok) return fail(r.code);
    after(() => flushEmailOutbox());
    refresh(id);
    revalidatePath("/seller/sales");
    return { ok: true, at: Date.now() };
  });
}
