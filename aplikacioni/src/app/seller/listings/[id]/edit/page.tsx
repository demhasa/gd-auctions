import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { ArrowLeft, ArrowRight, Camera, Check, ChevronLeft, ChevronRight, ExternalLink, Star, Trash2, X } from "lucide-react";
import { db } from "@/lib/db";
import {
  INSPECTION_RATINGS,
  INSPECTION_SECTIONS,
  inspectionItems,
  inspections,
  machineryAttributes,
  machineryCategories,
  machineryDocuments,
  machineryImages,
  storedFiles,
  type AttributeDefinition,
} from "@/lib/db/schema";
import { requireCompanyPage } from "@/lib/auth/guards";
import { getI18n } from "@/lib/i18n";
import { fmt } from "@/lib/i18n/format";
import { formatCents, toCents } from "@/lib/money";
import { utcToBerlinLocalInput } from "@/lib/time";
import { liveAuction, ownedListing } from "@/lib/services/listings";
import { getSettings } from "@/lib/services/settings";
import {
  deleteDocumentAction,
  imageAction,
  publishAction,
  saveAttributesAction,
  saveInspectionAction,
  saveSaleAction,
  updateBasicsAction,
} from "@/lib/actions/seller";
import { ActionButton, ActionForm, SubmitButton } from "@/components/client/forms";
import { DocumentUploader, ImageUploader } from "@/components/client/uploaders";
import { Alert, Badge, ButtonLink, Card, Container, Field, Input, PageHeader, Select, Textarea, cn } from "@/components/ui";
import { ListingBasicsFields } from "../../../shared";
import { STEPS, Steps, type Step } from "../../steps";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.listingForm.editTitle };
}

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ step?: string }> };

export default async function EditListingPage({ params, searchParams }: Props) {
  const { id } = await params;
  const { step: rawStep } = await searchParams;
  const s = await requireCompanyPage("SELLER", `/seller/listings/${id}/edit`);
  const { t, locale } = await getI18n();
  const m = await ownedListing(id, s.company.id);
  if (!m) notFound();
  const step: Step = (STEPS as readonly string[]).includes(rawStep ?? "") ? (rawStep as Step) : "basics";
  const [live, images, attrs, [category], docs, [insp], settings] = await Promise.all([
    liveAuction(id),
    db.select().from(machineryImages).where(eq(machineryImages.machineryId, id)).orderBy(asc(machineryImages.position)),
    db.select().from(machineryAttributes).where(eq(machineryAttributes.machineryId, id)),
    db.select().from(machineryCategories).where(eq(machineryCategories.id, m.categoryId)),
    db
      .select({ id: machineryDocuments.id, title: machineryDocuments.title, docType: machineryDocuments.docType, visibility: machineryDocuments.visibility, fileId: machineryDocuments.fileId, size: storedFiles.sizeBytes })
      .from(machineryDocuments)
      .innerJoin(storedFiles, eq(storedFiles.id, machineryDocuments.fileId))
      .where(eq(machineryDocuments.machineryId, id)),
    db.select().from(inspections).where(eq(inspections.machineryId, id)),
    getSettings(),
  ]);
  const items = insp ? await db.select().from(inspectionItems).where(eq(inspectionItems.inspectionId, insp.id)) : [];
  const hasBids = !!live && live.bidCount > 0;
  const schema = (category?.attributeSchema ?? []) as AttributeDefinition[];
  const attrMap = new Map(attrs.map((a) => [a.key, a]));
  const done: Step[] = [
    "basics",
    ...(attrs.length > 0 ? (["specs"] as const) : []),
    ...(images.length > 0 ? (["photos"] as const) : []),
    ...(docs.length > 0 ? (["documents"] as const) : []),
    ...(insp ? (["inspection"] as const) : []),
    ...(m.status !== "DRAFT" || (m.saleType === "FIXED_PRICE" ? m.fixedPrice : m.saleSettings?.startingPrice) ? (["sale"] as const) : []),
  ];
  const nextStep = STEPS[STEPS.indexOf(step) + 1];
  const prevStep = STEPS[STEPS.indexOf(step) - 1];

  return (
    <Container className="max-w-5xl py-8 sm:py-10">
      <Link href={`/seller/listings/${id}`} className="mb-3 inline-flex items-center gap-1 text-[13px] text-ink-500 hover:text-ink-950">
        <ArrowLeft className="size-4" /> {t.manage.title}
      </Link>
      <PageHeader
        title={m.title}
        eyebrow={
          <span className="flex items-center gap-2">
            {t.listingForm.editTitle} <Badge>{t.status.listing[m.status as keyof typeof t.status.listing]}</Badge>
          </span>
        }
        actions={
          m.status !== "DRAFT" && (
            <ButtonLink href={`/machines/${id}`} variant="secondary" size="sm">
              <ExternalLink className="size-4" /> {t.common.view}
            </ButtonLink>
          )
        }
      />
      {hasBids && <Alert tone="warning" className="mb-5">{t.listingForm.lockedWithBids}</Alert>}
      <Steps t={t} current={step} listingId={id} done={done} />

      <Card className="p-5 sm:p-7">
        {step === "basics" && (
          <ActionForm action={updateBasicsAction}>
            <input type="hidden" name="id" value={id} />
            <ListingBasicsFields t={t} locale={locale} m={m} locked={hasBids} />
            <StepFooter t={t} id={id} next={nextStep} />
          </ActionForm>
        )}

        {step === "specs" && (
          <ActionForm action={saveAttributesAction}>
            <input type="hidden" name="id" value={id} />
            <p className="mb-5 text-sm text-ink-500">{t.listingForm.specsHelp}</p>
            <div className="grid gap-4 sm:grid-cols-2">
              {schema.map((def) => {
                const a = attrMap.get(def.key);
                const label = `${locale === "de" ? def.labelDe : def.labelEn}${def.unit ? ` (${def.unit})` : ""}`;
                return (
                  <Field key={def.key} label={label} name={`attr:${def.key}`} optional={t.common.optional}>
                    {def.type === "select" ? (
                      <Select name={`attr:${def.key}`} defaultValue={a?.valueText ?? ""} disabled={hasBids}>
                        <option value="">—</option>
                        {def.options?.map((o) => (
                          <option key={o.value} value={o.value}>
                            {locale === "de" ? o.labelDe : o.labelEn}
                          </option>
                        ))}
                      </Select>
                    ) : (
                      <Input
                        name={`attr:${def.key}`}
                        inputMode={def.type === "number" ? "decimal" : undefined}
                        defaultValue={a ? (a.valueNumber !== null ? String(Number(a.valueNumber)) : (a.valueText ?? "")) : ""}
                        disabled={hasBids}
                      />
                    )}
                  </Field>
                );
              })}
            </div>
            <StepFooter t={t} id={id} next={nextStep} prev={prevStep} disabled={hasBids} />
          </ActionForm>
        )}

        {step === "photos" && (
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_260px]">
            <div>
              <p className="mb-4 text-sm text-ink-500">{fmt(t.listingForm.photosHelp, { max: settings.maxImagesPerListing })}</p>
              <ImageUploader listingId={id} remaining={settings.maxImagesPerListing - images.length} />
              {images.length === 0 ? (
                <Alert tone="info" className="mt-5">{t.listingForm.noPhotos}</Alert>
              ) : (
                <ul className="mt-6 grid gap-4 sm:grid-cols-2">
                  {images.map((img, i) => (
                    <li key={img.id} className={cn("overflow-hidden rounded-xl border bg-white", img.isMain ? "border-brand ring-2 ring-brand/50" : "border-ink-150")}>
                      <div className="relative aspect-[4/3] bg-ink-100">
                        <Image src={img.url} alt={img.caption ?? ""} fill sizes="(min-width: 640px) 33vw, 100vw" className="object-cover" />
                        {img.isMain && (
                          <span className="absolute top-2 left-2"><Badge tone="brand"><Star className="size-3" />{t.listingForm.mainImage}</Badge></span>
                        )}
                      </div>
                      <div className="space-y-2 p-3">
                        <ActionForm action={imageAction} className="flex gap-2" showSuccess={false}>
                          <input type="hidden" name="id" value={id} />
                          <input type="hidden" name="imageId" value={img.id} />
                          <input type="hidden" name="op" value="caption" />
                          <Input name="caption" defaultValue={img.caption ?? ""} placeholder={t.listingForm.caption} aria-label={t.listingForm.caption} className="h-9 py-1 text-sm" maxLength={140} />
                          <SubmitButton size="sm" variant="secondary"><Check className="size-3.5" /></SubmitButton>
                        </ActionForm>
                        <div className="flex flex-wrap gap-1.5">
                          {!img.isMain && (
                            <ActionButton action={imageAction} fields={{ id, imageId: img.id, op: "main" }} title={t.listingForm.setMain}>
                              <Star className="size-3.5" /> {t.listingForm.setMain}
                            </ActionButton>
                          )}
                          {i > 0 && (
                            <ActionButton action={imageAction} fields={{ id, imageId: img.id, op: "left" }} title={t.listingForm.moveUp}>
                              <ChevronLeft className="size-3.5" />
                            </ActionButton>
                          )}
                          {i < images.length - 1 && (
                            <ActionButton action={imageAction} fields={{ id, imageId: img.id, op: "right" }} title={t.listingForm.moveDown}>
                              <ChevronRight className="size-3.5" />
                            </ActionButton>
                          )}
                          <ActionButton action={imageAction} fields={{ id, imageId: img.id, op: "delete" }} variant="ghost" confirm={`${t.listingForm.deletePhoto}?`} title={t.listingForm.deletePhoto}>
                            <Trash2 className="size-3.5 text-danger" />
                          </ActionButton>
                        </div>
                        {img.credit && <p className="truncate text-[11px] text-ink-400">{img.credit}</p>}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <aside className="rounded-xl bg-ink-950 p-5 text-white">
              <p className="flex items-center gap-2 font-semibold"><Camera className="size-4 text-brand" />{t.listingForm.photoTips}</p>
              <ul className="mt-3 space-y-2.5 text-[13px] leading-relaxed text-ink-300">
                {t.listingForm.photoTipList.map((tip) => (
                  <li key={tip} className="flex gap-2"><Check className="mt-0.5 size-3.5 shrink-0 text-brand" />{tip}</li>
                ))}
              </ul>
            </aside>
            <div className="lg:col-span-2"><StepNav t={t} id={id} next={nextStep} prev={prevStep} /></div>
          </div>
        )}

        {step === "documents" && (
          <div className="space-y-6">
            <DocumentUploader listingId={id} />
            <ul className="divide-y divide-ink-100">
              {docs.map((d) => (
                <li key={d.id} className="flex items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-ink-950">{d.title}</p>
                    <p className="text-[12.5px] text-ink-500">
                      {t.docTypes[d.docType as keyof typeof t.docTypes]} · {Math.max(1, Math.round(d.size / 1024))} KB · {t.docVisibility[d.visibility as keyof typeof t.docVisibility]}
                    </p>
                  </div>
                  <a href={`/api/files/${d.fileId}`} className="text-[13px] font-medium text-ink-600 hover:underline">{t.common.open}</a>
                  <ActionButton action={deleteDocumentAction} fields={{ id, documentId: d.id }} variant="ghost" confirm={`${t.common.delete}?`}>
                    <X className="size-4 text-danger" />
                  </ActionButton>
                </li>
              ))}
            </ul>
            <StepNav t={t} id={id} next={nextStep} prev={prevStep} />
          </div>
        )}

        {step === "inspection" && (
          <ActionForm action={saveInspectionAction}>
            <input type="hidden" name="id" value={id} />
            <div className="space-y-6">
              <fieldset className="grid gap-3 sm:grid-cols-2">
                {(["SELLER", "INDEPENDENT"] as const).map((src) => (
                  <label key={src} className="cursor-pointer rounded-xl border border-ink-200 bg-white p-4 has-[:checked]:border-ink-950 has-[:checked]:ring-2 has-[:checked]:ring-brand/60">
                    <span className="flex items-center gap-2 font-semibold text-ink-950">
                      <input type="radio" name="source" value={src} defaultChecked={(insp?.source ?? "SELLER") === src} className="accent-ink-950" disabled={hasBids} />
                      {src === "SELLER" ? t.inspection.sourceSeller : t.inspection.sourceIndependent}
                    </span>
                    <span className="mt-1 block text-[13px] text-ink-500">
                      {src === "SELLER" ? t.inspection.sourceSellerHelp : t.inspection.sourceIndependentUnconfirmedHelp}
                    </span>
                  </label>
                ))}
              </fieldset>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label={t.inspection.inspector} name="inspectorName" optional={t.common.optional}>
                  <Input name="inspectorName" defaultValue={insp?.inspectorName ?? ""} />
                </Field>
                <Field label={t.inspection.organization} name="inspectorOrganization" optional={t.common.optional}>
                  <Input name="inspectorOrganization" defaultValue={insp?.inspectorOrganization ?? ""} />
                </Field>
                <Field label={t.inspection.qualification} name="inspectorQualification" optional={t.common.optional}>
                  <Input name="inspectorQualification" defaultValue={insp?.inspectorQualification ?? ""} />
                </Field>
                <Field label={t.inspection.inspectionDate} name="inspectionDate">
                  <Input type="date" name="inspectionDate" required defaultValue={insp?.inspectionDate ?? new Date().toISOString().slice(0, 10)} />
                </Field>
                <Field label={t.inspection.overall} name="overallRating">
                  <Select name="overallRating" defaultValue={insp?.overallRating ?? "GOOD"}>
                    {INSPECTION_RATINGS.map((r) => <option key={r} value={r}>{t.inspection.ratings[r]}</option>)}
                  </Select>
                </Field>
                <Field label={t.inspection.hoursVerified} name="hoursVerified">
                  <Select name="hoursVerified" defaultValue={insp?.hoursVerified === null || !insp ? "unknown" : insp.hoursVerified ? "yes" : "no"}>
                    <option value="unknown">{t.common.unknown}</option>
                    <option value="yes">{t.common.yes}</option>
                    <option value="no">{t.common.no}</option>
                  </Select>
                </Field>
              </div>
              <Field label={t.inspection.summary} name="summary">
                <Textarea name="summary" maxLength={4000} defaultValue={insp?.summary ?? ""} />
              </Field>
              <div className="overflow-hidden rounded-xl border border-ink-150">
                {INSPECTION_SECTIONS.map((sec) => {
                  const item = items.find((i) => i.section === sec);
                  return (
                    <div key={sec} className="grid gap-2 border-b border-ink-100 p-3 last:border-0 sm:grid-cols-[200px_160px_1fr] sm:items-center">
                      <span className="text-[14px] font-medium text-ink-900">{t.inspection.sections[sec]}</span>
                      <Select name={`rating:${sec}`} defaultValue={item?.rating ?? "SKIP"} aria-label={t.inspection.sections[sec]} className="h-9 py-1 text-sm">
                        <option value="SKIP">—</option>
                        {INSPECTION_RATINGS.map((r) => <option key={r} value={r}>{t.inspection.ratings[r]}</option>)}
                      </Select>
                      <Input name={`notes:${sec}`} defaultValue={item?.notes ?? ""} placeholder={t.inspection.notes} aria-label={`${t.inspection.notes} ${t.inspection.sections[sec]}`} className="h-9 py-1 text-sm" maxLength={1500} />
                    </div>
                  );
                })}
              </div>
              <Field label={t.inspection.pdf} name="pdf" optional={t.common.optional}>
                <input type="file" name="pdf" accept="application/pdf" className="block w-full text-sm text-ink-600 file:mr-3 file:rounded-md file:border-0 file:bg-ink-950 file:px-3 file:py-2 file:text-sm file:font-medium file:text-white" />
                {insp?.pdfFileId && (
                  <label className="mt-2 flex items-center gap-2 text-[13px] text-ink-600">
                    <input type="checkbox" name="removePdf" value="1" /> {t.common.remove}: <a href={`/api/files/${insp.pdfFileId}`} className="link">PDF</a>
                  </label>
                )}
              </Field>
              {insp?.platformConfirmedAt && <Alert tone="info">{t.inspection.sourceIndependentHelp}</Alert>}
            </div>
            <StepFooter t={t} id={id} next={nextStep} prev={prevStep} disabled={hasBids} />
          </ActionForm>
        )}

        {step === "sale" && (
          <div className="space-y-8">
            <ActionForm action={saveSaleAction} className="group/sale">
              <input type="hidden" name="id" value={id} />
              <fieldset disabled={hasBids || !!live} className="space-y-6">
                <legend className="mb-3 text-[15px] font-bold text-ink-950">{t.listingForm.saleType}</legend>
                <div className="grid gap-3 sm:grid-cols-2">
                  {(["AUCTION", "FIXED_PRICE"] as const).map((type) => (
                    <label key={type} className="cursor-pointer rounded-xl border border-ink-200 bg-white p-4 has-[:checked]:border-ink-950 has-[:checked]:ring-2 has-[:checked]:ring-brand/60">
                      <span className="flex items-center gap-2 font-semibold text-ink-950">
                        <input type="radio" name="saleType" value={type} defaultChecked={m.saleType === type} className="peer accent-ink-950" />
                        {type === "AUCTION" ? t.listingForm.auctionOption : t.listingForm.fixedOption}
                      </span>
                      <span className="mt-1 block text-[13px] text-ink-500">{type === "AUCTION" ? t.listingForm.auctionOptionHelp : t.listingForm.fixedOptionHelp}</span>
                    </label>
                  ))}
                </div>
                <div className="hidden gap-4 group-has-[input[value=AUCTION]:checked]/sale:grid sm:grid-cols-2">
                  <Field label={t.listingForm.startingPrice} name="startingPrice">
                    <Input name="startingPrice" inputMode="decimal" defaultValue={m.saleSettings?.startingPrice ? String(Number(m.saleSettings.startingPrice)) : ""} />
                  </Field>
                  <Field label={t.listingForm.increment} name="minIncrement">
                    <Input name="minIncrement" inputMode="decimal" defaultValue={m.saleSettings?.minIncrement ? String(Number(m.saleSettings.minIncrement)) : "500"} />
                  </Field>
                  <Field label={t.listingForm.reservePrice} name="reservePrice" help={t.listingForm.reserveHelp} optional={t.common.optional}>
                    <Input name="reservePrice" inputMode="decimal" defaultValue={m.saleSettings?.reservePrice ? String(Number(m.saleSettings.reservePrice)) : ""} />
                  </Field>
                  <Field label={t.listingForm.buyNowPrice} name="buyNowPrice" help={t.listingForm.buyNowHelp} optional={t.common.optional}>
                    <Input name="buyNowPrice" inputMode="decimal" defaultValue={m.saleSettings?.buyNowPrice ? String(Number(m.saleSettings.buyNowPrice)) : ""} />
                  </Field>
                  <Field label={t.listingForm.startsAt} name="startsAt" optional={t.common.optional}>
                    <Input type="datetime-local" name="startsAt" defaultValue={m.saleSettings?.startsAt ? utcToBerlinLocalInput(new Date(m.saleSettings.startsAt)) : ""} />
                  </Field>
                  <Field label={t.listingForm.duration} name="durationDays">
                    <Select name="durationDays" defaultValue={String(m.saleSettings?.durationDays ?? 7)}>
                      {[1, 3, 5, 7, 10, 14, 21, 28].map((d) => <option key={d} value={d}>{fmt(t.listingForm.days, { count: d })}</option>)}
                    </Select>
                  </Field>
                </div>
                <div className="hidden gap-4 group-has-[input[value=FIXED_PRICE]:checked]/sale:grid sm:grid-cols-2">
                  <Field label={t.listingForm.fixedPrice} name="fixedPrice">
                    <Input name="fixedPrice" inputMode="decimal" defaultValue={m.fixedPrice ? String(Number(m.fixedPrice)) : ""} />
                  </Field>
                  <label className="mt-7 flex items-center gap-2 text-sm text-ink-700">
                    <input type="checkbox" name="priceNegotiable" defaultChecked={m.priceNegotiable} className="size-4 accent-ink-950" />
                    {t.listingForm.negotiable}
                  </label>
                </div>
                <Field label={t.listingForm.vat} name="vatTreatment">
                  <Select name="vatTreatment" defaultValue={m.vatTreatment}>
                    <option value="NET_PLUS_VAT">{t.listingForm.vatNet}</option>
                    <option value="MARGIN_SCHEME">{t.listingForm.vatMargin}</option>
                  </Select>
                </Field>
                <p className="rounded-lg bg-ink-50 px-4 py-3 text-[13px] text-ink-600">
                  {settings.antiSnipeEnabled
                    ? fmt(t.auction.antiSnipeRule, { window: `${Math.round(settings.antiSnipeWindowSec / 60)} min`, extension: `${Math.round(settings.antiSnipeExtensionSec / 60)} min` })
                    : t.auction.antiSnipeOff}
                </p>
                <SubmitButton variant="secondary" pendingText={t.common.saving}>{t.common.save}</SubmitButton>
              </fieldset>
            </ActionForm>

            {(m.status === "DRAFT" || m.status === "WITHDRAWN" || (m.status === "ACTIVE" && m.saleType === "AUCTION" && !live)) && (
              <div className="rounded-xl border border-ink-150 bg-ink-50 p-5">
                <p className="font-semibold text-ink-950">{t.listingForm.publishRequirements}</p>
                <ul className="mt-3 space-y-2 text-sm">
                  {[
                    [t.listingForm.reqVerified, s.company.verificationStatus === "VERIFIED"],
                    [t.listingForm.reqPhoto, images.length > 0],
                    [t.listingForm.reqPrice, m.saleType === "FIXED_PRICE" ? !!m.fixedPrice : !!m.saleSettings?.startingPrice],
                  ].map(([label, ok]) => (
                    <li key={label as string} className="flex items-center gap-2">
                      {ok ? <Check className="size-4 text-success" /> : <X className="size-4 text-danger" />}
                      <span className={ok ? "text-ink-800" : "text-ink-500"}>{label}</span>
                    </li>
                  ))}
                </ul>
                {m.saleType === "AUCTION" && m.saleSettings?.startingPrice && (
                  <p className="mt-3 text-[13px] text-ink-600">
                    {t.listingForm.startingPrice}: <span className="num font-semibold">{formatCents(toCents(m.saleSettings.startingPrice)!, locale)}</span> · {fmt(t.listingForm.days, { count: m.saleSettings.durationDays ?? 7 })}
                  </p>
                )}
                <ActionForm action={publishAction} className="mt-4">
                  <input type="hidden" name="id" value={id} />
                  <SubmitButton variant="brand" size="lg" pendingText={t.listingForm.publishing}>
                    {m.status === "ACTIVE" ? t.listingForm.relist : t.listingForm.publish} <ArrowRight className="size-4" />
                  </SubmitButton>
                </ActionForm>
              </div>
            )}
          </div>
        )}
      </Card>
    </Container>
  );
}

function StepFooter({ t, id, next, prev, disabled }: { t: Awaited<ReturnType<typeof getI18n>>["t"]; id: string; next?: Step; prev?: Step; disabled?: boolean }) {
  return (
    <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-ink-100 pt-5">
      {prev ? <ButtonLink href={`/seller/listings/${id}/edit?step=${prev}`} variant="ghost"><ArrowLeft className="size-4" />{t.common.back}</ButtonLink> : <span />}
      <div className="flex gap-2">
        <SubmitButton variant="secondary" pendingText={t.common.saving} disabled={disabled}>{t.common.save}</SubmitButton>
        {next && <ButtonLink href={`/seller/listings/${id}/edit?step=${next}`}>{t.common.continue}<ArrowRight className="size-4" /></ButtonLink>}
      </div>
    </div>
  );
}

function StepNav({ t, id, next, prev }: { t: Awaited<ReturnType<typeof getI18n>>["t"]; id: string; next?: Step; prev?: Step }) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-ink-100 pt-5">
      {prev ? <ButtonLink href={`/seller/listings/${id}/edit?step=${prev}`} variant="ghost"><ArrowLeft className="size-4" />{t.common.back}</ButtonLink> : <span />}
      {next && <ButtonLink href={`/seller/listings/${id}/edit?step=${next}`}>{t.common.continue}<ArrowRight className="size-4" /></ButtonLink>}
    </div>
  );
}
