import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { after } from "next/server";
import { CalendarDays, Eye, Flag, Gauge, Heart, MapPin, MessageSquare, Settings2, ShieldCheck, Store } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { browseBlock } from "@/lib/access";
import { getAuctionState } from "@/lib/auctions/engine";
import { getI18n } from "@/lib/i18n";
import { fmt } from "@/lib/i18n/format";
import { formatMoney } from "@/lib/money";
import { formatDate, formatNumber } from "@/lib/time";
import { getMachineDetail, recordView, similarMachines } from "@/lib/services/machine-detail";
import { machineCardsByIds } from "@/lib/services/search";
import { askSellerAction, purchaseRequestAction, reportListing, toggleFavorite, toggleWatch } from "@/lib/actions/buyer";
import { BidPanel, type ViewerKind } from "@/components/client/bid-panel";
import { Gallery } from "@/components/client/gallery";
import { ActionButton, ActionForm, SubmitButton } from "@/components/client/forms";
import { CompareToggle, CompareBar } from "@/components/client/compare";
import { attributeValue, DocumentList, InspectionReport, SpecTable } from "@/components/machine-sections";
import { MachineCard } from "@/components/machine-card";
import {
  Alert,
  Badge,
  ButtonLink,
  Card,
  CardHeader,
  CompanyAvatar,
  ConditionBadge,
  Container,
  DocumentsBadge,
  InspectionBadge,
  Input,
  Select,
  Textarea,
  VerifiedBadge,
} from "@/components/ui";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const d = await getMachineDetail(id, await getSession());
  return d ? { title: d.machine.title, description: d.machine.description.slice(0, 160) } : {};
}

export default async function MachinePage({ params }: Props) {
  const { id } = await params;
  const [{ t, locale }, session] = await Promise.all([getI18n(), getSession()]);
  const block = await browseBlock(session);
  if (block === "LOGIN") redirect(`/login?next=/machines/${id}`);
  if (block === "VERIFY") redirect("/verification");
  const d = await getMachineDetail(id, session);
  if (!d) notFound();
  const { machine: m } = d;
  after(() => recordView(m.id, session, m.sellerCompanyId));

  const auctionState =
    d.auction && m.saleType === "AUCTION"
      ? await getAuctionState(d.auction.id, {
          userId: session?.user.id ?? null,
          companyId: session?.company?.id ?? null,
          isAdmin: d.isAdmin,
        })
      : null;
  const viewer: ViewerKind = !session
    ? "anon"
    : d.isAdmin
      ? "admin"
      : d.isOwner
        ? "own"
        : session.company?.role === "SELLER"
          ? "seller"
          : session.company?.verificationStatus !== "VERIFIED"
            ? "unverified"
            : "buyer";

  const similar = await machineCardsByIds(await similarMachines(m.categoryId, m.id));
  const categoryName = locale === "de" ? d.category.nameDe : d.category.nameEn;
  const attrByKey = new Map(d.attributes.map((a) => [a.key, a]));
  const specRows = [
    { label: t.machine.manufacturer, value: m.manufacturer },
    { label: t.machine.model, value: m.model },
    { label: t.machine.category, value: categoryName },
    { label: t.machine.year, value: String(m.year) },
    { label: t.machine.hours, value: m.operatingHours !== null ? `${formatNumber(m.operatingHours, locale)} ${t.common.hours}` : null },
    { label: t.machine.mileage, value: m.mileageKm !== null ? `${formatNumber(m.mileageKm, locale)} km` : null },
    {
      label: t.machine.serial,
      value: d.isOwner || d.isAdmin || session?.company?.verificationStatus === "VERIFIED" ? m.serialNumber : m.serialNumber ? "••••••••" : null,
    },
    { label: t.machine.location, value: `${m.locationPostalCode ?? ""} ${m.locationCity}, ${m.country}`.trim() },
    ...d.schema.map((def) => ({ label: locale === "de" ? def.labelDe : def.labelEn, value: attributeValue(def, attrByKey.get(def.key), locale) })),
  ];
  const established = d.seller.completedSales >= 3;
  const canInteract = !!session?.company && !d.isOwner && session.company.role === "BUYER";
  const fixedAvailable = m.saleType === "FIXED_PRICE" && m.status === "ACTIVE";
  const openReq = d.openRequest && ["PENDING", "INFO_REQUESTED", "ACCEPTED"].includes(d.openRequest.status) ? d.openRequest : null;

  return (
    <Container className="py-6 sm:py-8">
      <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap items-center gap-1.5 text-[13px] text-ink-500">
        <Link href="/marketplace" className="hover:text-ink-950">
          {t.market.title}
        </Link>
        <span>/</span>
        <Link href={`/marketplace?category=${d.category.slug}`} className="hover:text-ink-950">
          {categoryName}
        </Link>
        <span>/</span>
        <span className="truncate text-ink-800">{m.manufacturer} {m.model}</span>
      </nav>

      {m.status === "DRAFT" && <Alert tone="warning" className="mb-5">{t.status.listing.DRAFT}</Alert>}
      {m.status === "REMOVED" && <Alert tone="danger" className="mb-5">{t.status.listing.REMOVED}: {m.removedReason}</Alert>}
      {m.status === "SOLD" && <Alert tone="info" className="mb-5">{t.machine.soldNotice}</Alert>}
      {m.status === "RESERVED" && (
        <Alert tone={d.reservedForViewer ? "success" : "info"} className="mb-5">
          {d.reservedForViewer ? t.purchase.reservedForYou : t.machine.reservedNotice}
        </Alert>
      )}
      {d.isOwner && (
        <Alert tone="info" className="mb-5" action={<ButtonLink href={`/seller/listings/${m.id}`} size="sm"><Settings2 className="size-4" />{t.machine.manageListing}</ButtonLink>}>
          {t.machine.ownListing}
        </Alert>
      )}

      <div className="grid gap-x-8 gap-y-6 lg:grid-cols-[minmax(0,1fr)_400px] lg:grid-rows-[auto_1fr]">
        {/* Order on phones: gallery & title → bid / purchase panel → details. On desktop the panel
            is a sticky right column spanning both rows. */}
        <div className="min-w-0 space-y-6 lg:col-start-1">
          <Gallery images={d.images.map((i) => ({ id: i.id, url: i.url, caption: i.caption, credit: i.credit }))} title={m.title} />

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="dark">{t.saleTypes[m.saleType as "AUCTION" | "FIXED_PRICE"]}</Badge>
              <ConditionBadge condition={m.condition} label={t.conditions[m.condition as keyof typeof t.conditions]} />
              {d.inspection && (
                <InspectionBadge
                  label={d.inspection.source === "INDEPENDENT" && d.inspection.platformConfirmedAt ? t.inspection.sourceIndependent : t.inspection.available}
                  independent={d.inspection.source === "INDEPENDENT" && !!d.inspection.platformConfirmedAt}
                />
              )}
              {d.documents.length > 0 && <DocumentsBadge label={t.trust.documents} />}
            </div>
            <h1 className="mt-3 text-[26px] leading-tight font-extrabold text-ink-950 sm:text-[32px]">{m.title}</h1>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-[14px] text-ink-600">
              <span className="inline-flex items-center gap-1.5"><CalendarDays className="size-4 text-ink-400" />{m.year}</span>
              <span className="inline-flex items-center gap-1.5">
                <Gauge className="size-4 text-ink-400" />
                <span className="num">
                  {m.mileageKm !== null ? `${formatNumber(m.mileageKm, locale)} km` : `${formatNumber(m.operatingHours, locale)} ${t.common.hours}`}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5"><MapPin className="size-4 text-ink-400" />{m.locationCity}</span>
              <span className="inline-flex items-center gap-1.5"><Eye className="size-4 text-ink-400" />{fmt(t.machine.views, { count: formatNumber(m.viewCount, locale) })}</span>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {session ? (
                <ActionButton action={toggleFavorite} fields={{ id: m.id }} variant="secondary" size="md">
                  <Heart className={d.isFavorite ? "size-4 fill-danger text-danger" : "size-4"} />
                  {d.isFavorite ? t.machine.favorited : t.machine.favorite}
                </ActionButton>
              ) : (
                <ButtonLink href={`/login?next=/machines/${m.id}`} variant="secondary">
                  <Heart className="size-4" /> {t.machine.favorite}
                </ButtonLink>
              )}
              {session && auctionState && !d.isOwner && (
                <ActionButton action={toggleWatch} fields={{ id: auctionState.id }} variant="secondary" size="md">
                  <Eye className="size-4" />
                  {auctionState.viewer.isWatching ? t.buyer.watching : t.buyer.watch}
                </ActionButton>
              )}
              <CompareToggle id={m.id} className="h-10 px-3.5 text-sm" />
            </div>
          </div>
        </div>

        {/* ── side column ── */}
        <aside id="deal" className="scroll-mt-24 space-y-5 lg:sticky lg:top-24 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start">
          {auctionState && <BidPanel initial={auctionState} viewer={viewer} loginHref={`/login?next=/machines/${m.id}`} />}

          {m.saleType === "FIXED_PRICE" && (
            <Card className="overflow-hidden">
              <div className="border-b border-ink-100 bg-ink-950 px-5 py-3 text-[14px] font-semibold text-white">{t.purchase.title}</div>
              <div className="p-5">
                <p className="text-[13px] text-ink-500">{t.purchase.price}</p>
                <p className="num font-display text-[34px] leading-none font-extrabold text-ink-950">{formatMoney(m.fixedPrice, locale)}</p>
                <p className="mt-1.5 text-[12px] text-ink-400">
                  {m.vatTreatment === "MARGIN_SCHEME" ? t.common.marginScheme : t.common.exclVat}
                  {m.priceNegotiable && <> · <span className="font-semibold text-ink-700">{t.purchase.negotiable}</span></>}
                </p>
                <div className="mt-5">
                  {openReq ? (
                    <Alert tone={openReq.status === "ACCEPTED" ? "success" : "info"} title={t.status.purchase[openReq.status as keyof typeof t.status.purchase]}>
                      {formatMoney(openReq.offeredPrice, locale)} · {formatDate(openReq.createdAt, locale)}
                      {openReq.sellerNote && <p className="mt-1 italic">„{openReq.sellerNote}“</p>}
                    </Alert>
                  ) : !fixedAvailable ? null : viewer === "buyer" ? (
                    <div className="space-y-3">
                      <ActionForm action={purchaseRequestAction}>
                        <input type="hidden" name="id" value={m.id} />
                        <input type="hidden" name="kind" value="BUY_NOW" />
                        <Textarea name="message" placeholder={t.purchase.messagePlaceholder} className="min-h-20 text-sm" aria-label={t.purchase.message} />
                        <SubmitButton variant="brand" size="lg" className="mt-3 w-full" confirm={fmt(t.purchase.confirmBuy, { price: formatMoney(m.fixedPrice, locale) })}>
                          {t.purchase.requestBuy}
                        </SubmitButton>
                      </ActionForm>
                      {m.priceNegotiable && (
                        <details className="rounded-lg border border-ink-150">
                          <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-ink-800">{t.purchase.makeOffer}</summary>
                          <ActionForm action={purchaseRequestAction} className="space-y-3 px-4 pb-4">
                            <input type="hidden" name="id" value={m.id} />
                            <input type="hidden" name="kind" value="OFFER" />
                            <Input name="offer" inputMode="decimal" required placeholder={t.purchase.offerAmount} aria-label={t.purchase.offerAmount} />
                            <Textarea name="message" placeholder={t.purchase.messagePlaceholder} className="min-h-16 text-sm" aria-label={t.purchase.message} />
                            <SubmitButton variant="secondary" className="w-full">{t.purchase.makeOffer}</SubmitButton>
                          </ActionForm>
                        </details>
                      )}
                    </div>
                  ) : viewer === "anon" ? (
                    <ButtonLink href={`/login?next=/machines/${m.id}`} variant="brand" size="lg" className="w-full">
                      {t.auction.loginToBid}
                    </ButtonLink>
                  ) : viewer === "unverified" ? (
                    <Alert tone="warning">{t.common.errorNotVerified}</Alert>
                  ) : viewer === "seller" ? (
                    <Alert tone="info">{t.auction.sellersCannotBid}</Alert>
                  ) : null}
                </div>
                <p className="mt-4 text-[12px] leading-relaxed text-ink-500">{t.purchase.notice}</p>
              </div>
            </Card>
          )}

          <Card>
            <CardHeader title={t.machine.seller} />
            <div className="p-5">
              <Link href={`/companies/${d.seller.slug}`} className="flex items-center gap-3 hover:opacity-90">
                <CompanyAvatar name={d.seller.legalName} logoUrl={d.seller.logoUrl} size={44} />
                <div className="min-w-0">
                  <p className="truncate font-semibold text-ink-950">{d.seller.legalName}</p>
                  <p className="text-[13px] text-ink-500">{d.seller.city}, {d.seller.country}</p>
                </div>
              </Link>
              <div className="mt-4 flex flex-wrap gap-2">
                {d.seller.verificationStatus === "VERIFIED" ? (
                  <VerifiedBadge label={t.trust.verified} title={t.trust.verifiedHelp} />
                ) : (
                  <Badge tone="warning">{t.trust.notVerified}</Badge>
                )}
                {established && <Badge tone="brand" title={t.trust.establishedHelp}><Store className="size-3.5" />{t.trust.established}</Badge>}
              </div>
              <p className="mt-3 text-[13px] text-ink-500">
                {fmt(t.machine.memberSince, { date: formatDate(d.seller.createdAt, locale) })} · {fmt(t.machine.activeListings, { count: d.seller.activeListings })}
              </p>
            </div>
          </Card>

          {canInteract && m.status !== "SOLD" && (
            <Card>
              <CardHeader title={<span className="flex items-center gap-2"><MessageSquare className="size-4 text-ink-400" />{t.machine.ask}</span>} />
              <ActionForm action={askSellerAction} resetOnSuccess className="space-y-3 p-5">
                <input type="hidden" name="id" value={m.id} />
                <Select name="topic" aria-label={t.machine.askTopic} defaultValue="GENERAL">
                  {Object.entries(t.machine.topics).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </Select>
                <Textarea name="body" required maxLength={4000} placeholder={t.machine.askPlaceholder} aria-label={t.machine.ask} />
                <SubmitButton className="w-full" pendingText={t.common.sending}>{t.common.send}</SubmitButton>
                <p className="text-[12px] text-ink-500">{t.messages.contactHidden}</p>
              </ActionForm>
            </Card>
          )}

          {session && !d.isOwner && (
            <details className="rounded-xl border border-ink-150 bg-white">
              <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-3 text-[13px] font-medium text-ink-500 hover:text-danger [&::-webkit-details-marker]:hidden">
                <Flag className="size-4" /> {t.machine.report}
              </summary>
              <ActionForm action={reportListing} resetOnSuccess className="space-y-3 px-5 pb-5">
                <input type="hidden" name="id" value={m.id} />
                <Textarea name="reason" required minLength={5} placeholder={t.machine.reportReason} aria-label={t.machine.reportReason} className="min-h-20" />
                <SubmitButton variant="secondary" size="sm">{t.common.submit}</SubmitButton>
              </ActionForm>
            </details>
          )}
          <p className="text-center text-[12px] text-ink-400">{t.machine.listingId}: <span className="num">{m.id.slice(0, 8).toUpperCase()}</span></p>
        </aside>

        {/* ── details ── */}
        <div className="min-w-0 space-y-6 lg:col-start-1">
          <Card>
            <CardHeader title={t.machine.specifications} />
            <div className="px-5 pt-1 pb-4">
              <SpecTable rows={specRows} />
            </div>
          </Card>

          <Card>
            <CardHeader title={t.machine.description} />
            <div className="space-y-5 p-5">
              <p className="text-[15px] leading-relaxed whitespace-pre-line text-ink-700">{m.description || "—"}</p>
              <div className="rounded-xl bg-ink-50 p-4">
                <p className="text-[13px] font-semibold text-ink-800">{t.machine.conditionByseller}</p>
                <div className="mt-1.5 flex items-center gap-2">
                  <ConditionBadge condition={m.condition} label={t.conditions[m.condition as keyof typeof t.conditions]} />
                  <span className="text-[13px] text-ink-500">{t.conditionHelp[m.condition as keyof typeof t.conditionHelp]}</span>
                </div>
                {m.conditionNotes && <p className="mt-2 text-[14px] whitespace-pre-line text-ink-700">{m.conditionNotes}</p>}
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title={t.inspection.title} />
            <div className="p-5">
              {d.inspection ? (
                <InspectionReport inspection={d.inspection} t={t} locale={locale} compact fullHref={`/machines/${m.id}/inspection`} />
              ) : (
                <p className="text-sm text-ink-500">{t.inspection.noReport}</p>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title={t.machine.documents} />
            <div className="px-5 pb-3">
              <DocumentList documents={d.documents} t={t} />
            </div>
          </Card>

          <p className="flex gap-2 text-[13px] leading-relaxed text-ink-500">
            <ShieldCheck className="mt-0.5 size-4 shrink-0" />
            {t.trust.sellerResponsibility}
          </p>
        </div>
      </div>

      {similar.length > 0 && (
        <section className="mt-14">
          <h2 className="mb-5 text-[22px] font-bold text-ink-950">{t.machine.similar}</h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {similar.map((c) => (
              <MachineCard key={c.id} card={c} t={t} locale={locale} />
            ))}
          </div>
        </section>
      )}
      <CompareBar />
    </Container>
  );
}
