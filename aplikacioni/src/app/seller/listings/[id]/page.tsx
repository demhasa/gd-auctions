import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { ArrowLeft, Eye, Gavel, Heart, Pencil, Users } from "lucide-react";
import { db } from "@/lib/db";
import { auctions, bids, companies, machineryImages, transactions } from "@/lib/db/schema";
import { requireCompanyPage } from "@/lib/auth/guards";
import { getI18n } from "@/lib/i18n";
import { fmt } from "@/lib/i18n/format";
import { formatMoney } from "@/lib/money";
import { formatDateTime, formatTimeWithSeconds } from "@/lib/time";
import { ownedListing } from "@/lib/services/listings";
import { purchaseRequestsForSeller } from "@/lib/services/dashboards";
import {
  cancelAuctionAction,
  decideOutcomeAction,
  markSoldAction,
  releaseReservationAction,
  respondRequestAction,
  withdrawAction,
} from "@/lib/actions/seller";
import { ActionButton, ActionForm, SubmitButton } from "@/components/client/forms";
import { Countdown } from "@/components/client/countdown";
import { Alert, Badge, ButtonLink, Card, CardHeader, Container, Input, PageHeader, Stat, Textarea } from "@/components/ui";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.manage.title };
}

export default async function ManageListingPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ published?: string }> }) {
  const { id } = await params;
  const { published } = await searchParams;
  const s = await requireCompanyPage("SELLER", `/seller/listings/${id}`);
  const { t, locale } = await getI18n();
  const m = await ownedListing(id, s.company.id);
  if (!m) notFound();

  const [[auction], [image], requests, [tx], [counts]] = await Promise.all([
    db.select().from(auctions).where(eq(auctions.machineryId, id)).orderBy(desc(auctions.createdAt)).limit(1),
    db.select().from(machineryImages).where(eq(machineryImages.machineryId, id)).orderBy(desc(machineryImages.isMain), asc(machineryImages.position)).limit(1),
    purchaseRequestsForSeller(s.company.id, id),
    db
      .select({ t: transactions, buyer: companies.legalName })
      .from(transactions)
      .innerJoin(companies, eq(companies.id, transactions.buyerCompanyId))
      .where(and(eq(transactions.machineryId, id), inArray(transactions.status, ["PENDING_AGREEMENT", "COMPLETED"])))
      .orderBy(desc(transactions.createdAt))
      .limit(1),
    db.execute<{ favorites: number; watchers: number; interested: number }>(sql`
      select (select count(*)::int from favorites where machinery_id = ${id}) as favorites,
        (select count(*)::int from watched_auctions w join auctions a on a.id = w.auction_id where a.machinery_id = ${id}) as watchers,
        (select count(distinct x)::int from (
          select b.bidder_company_id as x from bids b join auctions a on a.id = b.auction_id where a.machinery_id = ${id}
          union select buyer_company_id from purchase_requests where machinery_id = ${id}
          union select buyer_company_id from conversations where machinery_id = ${id}) q) as interested`).then((r) => r.rows),
  ]);
  const bidRows = auction
    ? await db
        .select({ id: bids.id, amount: bids.amount, createdAt: bids.createdAt, company: companies.legalName, verified: companies.verificationStatus, isBuyNow: bids.isBuyNow, causedExtension: bids.causedExtension })
        .from(bids)
        .innerJoin(companies, eq(companies.id, bids.bidderCompanyId))
        .where(eq(bids.auctionId, auction.id))
        .orderBy(desc(bids.createdAt))
    : [];
  const winner = auction?.winningBidId ? bidRows.find((b) => b.id === auction.winningBidId) : null;
  const liveAuction = auction?.status === "ACTIVE" ? auction : null;

  return (
    <Container className="py-8 sm:py-10">
      <Link href="/seller/listings" className="mb-3 inline-flex items-center gap-1 text-[13px] text-ink-500 hover:text-ink-950">
        <ArrowLeft className="size-4" /> {t.seller.myListings}
      </Link>
      <PageHeader
        eyebrow={t.manage.title}
        title={m.title}
        actions={
          <>
            <ButtonLink href={`/seller/listings/${id}/edit`} variant="secondary"><Pencil className="size-4" />{t.common.edit}</ButtonLink>
            {m.status !== "DRAFT" && <ButtonLink href={`/machines/${id}`} variant="secondary"><Eye className="size-4" />{t.common.view}</ButtonLink>}
          </>
        }
      />

      {published && (
        <Alert tone="success" className="mb-6" action={<ButtonLink href={`/machines/${id}`} size="sm">{t.common.view}</ButtonLink>}>
          {t.listingForm.published}
        </Alert>
      )}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          {/* Outcome decision */}
          {auction?.status === "CLOSED" && auction.sellerDecision === "PENDING" && winner && (
            <Card className="border-brand-600/60">
              <CardHeader title={t.manage.outcomeTitle} subtitle={t.status.outcome[auction.outcome as keyof typeof t.status.outcome]} />
              <div className="space-y-4 p-5">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <p className="text-[13px] text-ink-500">{t.auction.currentBid}</p>
                    <p className="num font-display text-[30px] font-extrabold text-ink-950">{formatMoney(winner.amount, locale)}</p>
                    <p className="text-sm text-ink-700">{winner.company}</p>
                  </div>
                  {auction.reservePrice && (
                    <p className="text-sm text-ink-500">{t.auction.reserve}: <span className="num font-semibold text-ink-900">{formatMoney(auction.reservePrice, locale)}</span></p>
                  )}
                </div>
                <Alert tone={auction.outcome === "RESERVE_MET" ? "success" : "warning"}>
                  {auction.outcome === "RESERVE_MET" ? t.manage.outcomeHelpMet : t.manage.outcomeHelpNotMet}
                </Alert>
                <div className="flex flex-wrap gap-2">
                  <ActionButton action={decideOutcomeAction} fields={{ id, auctionId: auction.id, decision: "ACCEPT" }} variant="brand" size="md" confirm={fmt(t.manage.acceptConfirm, { amount: formatMoney(winner.amount, locale), company: winner.company })}>
                    {t.manage.accept}
                  </ActionButton>
                  <ActionButton action={decideOutcomeAction} fields={{ id, auctionId: auction.id, decision: "DECLINE" }} variant="secondary" size="md" confirm={t.manage.declineConfirm}>
                    {t.manage.decline}
                  </ActionButton>
                </div>
              </div>
            </Card>
          )}

          {/* Transaction */}
          {tx && (
            <Card>
              <CardHeader title={tx.t.status === "COMPLETED" ? t.status.transaction.COMPLETED : t.manage.transaction} />
              <div className="space-y-4 p-5">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <p className="text-sm text-ink-700">{tx.buyer}</p>
                    <p className="num font-display text-[26px] font-extrabold text-ink-950">{formatMoney(tx.t.agreedPrice, locale)}</p>
                    <p className="text-[12.5px] text-ink-500">{formatDateTime(tx.t.createdAt, locale)}</p>
                  </div>
                  <Badge tone={tx.t.status === "COMPLETED" ? "success" : "brand"}>{t.status.transaction[tx.t.status as keyof typeof t.status.transaction]}</Badge>
                </div>
                {tx.t.status === "PENDING_AGREEMENT" && (
                  <>
                    <p className="text-sm text-ink-600">{t.manage.transactionHelp}</p>
                    <div className="flex flex-wrap gap-2">
                      <ActionButton action={markSoldAction} fields={{ id }} variant="primary" size="md" confirm={t.listingForm.markSoldConfirm}>{t.listingForm.markSold}</ActionButton>
                      <ActionButton action={releaseReservationAction} fields={{ id }} variant="secondary" size="md" confirm={t.manage.releaseConfirm}>{t.manage.releaseReservation}</ActionButton>
                      <ButtonLink href="/messages" variant="ghost">{t.nav.messages}</ButtonLink>
                    </div>
                  </>
                )}
              </div>
            </Card>
          )}

          {/* Bids */}
          {m.saleType === "AUCTION" && (
            <Card>
              <CardHeader
                title={t.manage.bidsReceived}
                subtitle={auction ? `${t.status.auction[auction.status === "ACTIVE" ? "LIVE" : auction.status === "CLOSED" ? "CLOSED" : "CANCELLED"]} · ${fmt(t.auction.bidCount, { count: auction.bidCount })}` : undefined}
              />
              {bidRows.length === 0 ? (
                <p className="px-5 py-6 text-sm text-ink-500">{t.auction.noBidsYet}</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[520px] text-[14px]">
                    <thead className="bg-ink-50 text-left text-[12px] font-semibold tracking-wide text-ink-500 uppercase">
                      <tr><th className="px-5 py-2.5">{t.auction.bidder}</th><th className="px-3 py-2.5">{t.auction.time}</th><th className="px-5 py-2.5 text-right">{t.auction.amount}</th></tr>
                    </thead>
                    <tbody className="divide-y divide-ink-100">
                      {bidRows.map((b, i) => (
                        <tr key={b.id} className={i === 0 ? "font-semibold" : ""}>
                          <td className="px-5 py-2.5">
                            {b.company}
                            {b.isBuyNow && <Badge tone="dark" className="ml-2">{t.auction.buyNow}</Badge>}
                            {b.causedExtension && <Badge tone="warning" className="ml-2">+⏱</Badge>}
                          </td>
                          <td className="num px-3 py-2.5 text-[13px] font-normal text-ink-500">{formatTimeWithSeconds(b.createdAt, locale)}</td>
                          <td className="num px-5 py-2.5 text-right">{formatMoney(b.amount, locale)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {/* Purchase requests */}
          {m.saleType === "FIXED_PRICE" && (
            <Card>
              <CardHeader title={t.manage.requestsTitle} />
              {requests.length === 0 ? (
                <p className="px-5 py-6 text-sm text-ink-500">{t.manage.noRequests}</p>
              ) : (
                <ul className="divide-y divide-ink-100">
                  {requests.map((r) => (
                    <RequestItem key={r.id} r={r} listingId={id} t={t} locale={locale} canAccept={m.status === "ACTIVE"} />
                  ))}
                </ul>
              )}
            </Card>
          )}
        </div>

        <aside className="space-y-5">
          <Card className="overflow-hidden">
            <div className="relative aspect-[16/10] bg-ink-100">{image && <Image src={image.url} alt="" fill sizes="360px" className="object-cover" />}</div>
            <div className="space-y-3 p-5">
              <div className="flex flex-wrap gap-2">
                <Badge>{t.status.listing[m.status as keyof typeof t.status.listing]}</Badge>
                <Badge tone="dark">{t.saleTypes[m.saleType as "AUCTION" | "FIXED_PRICE"]}</Badge>
              </div>
              {liveAuction && (
                <div className="text-sm text-ink-600">
                  <p>{t.auction.currentBid}: <span className="num font-semibold text-ink-950">{formatMoney(liveAuction.currentPrice ?? liveAuction.startingPrice, locale)}</span></p>
                  <p>{t.auction.timeLeft}: <Countdown to={liveAuction.endsAt.toISOString()} endedLabel={t.market.ended} className="font-semibold text-ink-950" /></p>
                  {liveAuction.reservePrice && <p>{t.auction.reserve}: <span className="num">{formatMoney(liveAuction.reservePrice, locale)}</span></p>}
                </div>
              )}
              {m.saleType === "FIXED_PRICE" && <p className="num font-display text-[22px] font-bold">{formatMoney(m.fixedPrice, locale)}</p>}
            </div>
          </Card>
          <div className="grid grid-cols-2 gap-3">
            <Stat label={t.seller.views} value={m.viewCount} icon={Eye} />
            <Stat label={t.manage.interestedCompanies} value={counts.interested} icon={Users} />
            <Stat label={t.nav.watchlist} value={counts.watchers} icon={Gavel} />
            <Stat label={t.nav.favorites} value={counts.favorites} icon={Heart} />
          </div>
          <Card className="space-y-3 p-5">
            {m.status === "ACTIVE" && (!liveAuction || liveAuction.bidCount === 0) && (
              <ActionButton action={withdrawAction} fields={{ id }} variant="secondary" size="md" confirm={t.listingForm.withdrawConfirm} className="w-full [&>button]:w-full">
                {t.listingForm.withdraw}
              </ActionButton>
            )}
            {m.status === "DRAFT" && <ButtonLink href={`/seller/listings/${id}/edit?step=sale`} variant="brand" className="w-full">{t.listingForm.publish}</ButtonLink>}
            {(m.status === "WITHDRAWN" || (m.status === "ACTIVE" && m.saleType === "AUCTION" && !liveAuction)) && (
              <ButtonLink href={`/seller/listings/${id}/edit?step=sale`} variant="brand" className="w-full">{t.listingForm.relist}</ButtonLink>
            )}
            {m.status === "ACTIVE" && !liveAuction?.bidCount && (
              <ActionButton action={markSoldAction} fields={{ id, outside: "1" }} variant="ghost" size="md" confirm={t.listingForm.markSoldConfirm} className="w-full [&>button]:w-full">
                {t.listingForm.markSoldOutside}
              </ActionButton>
            )}
            {liveAuction && liveAuction.bidCount > 0 && (
              <details className="rounded-lg border border-danger/20">
                <summary className="cursor-pointer px-4 py-2.5 text-sm font-medium text-danger">{t.listingForm.cancelAuction}</summary>
                <ActionForm action={cancelAuctionAction} className="space-y-2 px-4 pb-4">
                  <input type="hidden" name="id" value={id} />
                  <p className="text-[12.5px] text-ink-600">{t.listingForm.cancelAuctionConfirm}</p>
                  <Input name="reason" required minLength={5} placeholder={t.listingForm.cancelReason} aria-label={t.listingForm.cancelReason} />
                  <SubmitButton variant="danger" size="sm" confirm={t.listingForm.cancelAuctionConfirm}>{t.listingForm.cancelAuction}</SubmitButton>
                </ActionForm>
              </details>
            )}
          </Card>
        </aside>
      </div>
    </Container>
  );
}

function RequestItem({
  r,
  listingId,
  t,
  locale,
  canAccept,
}: {
  r: Awaited<ReturnType<typeof purchaseRequestsForSeller>>[number];
  listingId: string;
  t: Awaited<ReturnType<typeof getI18n>>["t"];
  locale: "en" | "de";
  canAccept: boolean;
}) {
  const open = ["PENDING", "INFO_REQUESTED"].includes(r.status);
  return (
    <li className="space-y-3 px-5 py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-semibold text-ink-950">{r.company_name}</p>
          <p className="text-[12.5px] text-ink-500">
            {r.kind === "OFFER" ? t.purchase.makeOffer : t.purchase.requestBuy} · {formatDateTime(r.created_at, locale)}
          </p>
        </div>
        <div className="text-right">
          <p className="num font-display text-[20px] font-bold">{formatMoney(r.offered_price, locale)}</p>
          <Badge tone={r.status === "ACCEPTED" ? "success" : open ? "warning" : "neutral"}>{t.status.purchase[r.status as keyof typeof t.status.purchase]}</Badge>
        </div>
      </div>
      {r.message && <p className="rounded-lg bg-ink-50 px-3 py-2 text-[13.5px] text-ink-700">„{r.message}“</p>}
      {r.seller_note && <p className="text-[13px] text-ink-500">{t.manage.sellerNote}: {r.seller_note}</p>}
      {open && (
        <div className="flex flex-wrap items-start gap-2">
          {canAccept && (
            <ActionButton action={respondRequestAction} fields={{ requestId: r.id, id: listingId, op: "ACCEPT" }} variant="brand" size="md">
              {t.manage.acceptRequest}
            </ActionButton>
          )}
          <ActionButton action={respondRequestAction} fields={{ requestId: r.id, id: listingId, op: "REJECT" }} variant="secondary" size="md" confirm={`${t.manage.rejectRequest}?`}>
            {t.manage.rejectRequest}
          </ActionButton>
          <details className="w-full">
            <summary className="cursor-pointer text-[13px] font-medium text-ink-600">{t.manage.askInfo}</summary>
            <ActionForm action={respondRequestAction} className="mt-2 flex flex-col gap-2 sm:flex-row" resetOnSuccess>
              <input type="hidden" name="requestId" value={r.id} />
              <input type="hidden" name="id" value={listingId} />
              <input type="hidden" name="op" value="INFO" />
              <Textarea name="note" required placeholder={t.manage.infoPlaceholder} className="min-h-16" aria-label={t.manage.askInfo} />
              <SubmitButton variant="secondary">{t.common.send}</SubmitButton>
            </ActionForm>
          </details>
        </div>
      )}
    </li>
  );
}
