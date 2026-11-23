import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Activity, ArrowRight, Eye, FilePen, Gavel, Inbox, Percent, Plus, Trophy, Users } from "lucide-react";
import { requireCompanyPage } from "@/lib/auth/guards";
import { getI18n } from "@/lib/i18n";
import { fmt } from "@/lib/i18n/format";
import { sellerOverview } from "@/lib/services/dashboards";
import { formatMoney } from "@/lib/money";
import { formatDateTime, formatNumber } from "@/lib/time";
import { VerificationBanner } from "@/components/verification-banner";
import { Countdown } from "@/components/client/countdown";
import { Badge, ButtonLink, Card, CardHeader, Container, EmptyState, PageHeader, Stat } from "@/components/ui";
import { SellerNav } from "./shared";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.seller.dashboardTitle };
}

export default async function SellerDashboard() {
  const s = await requireCompanyPage("SELLER", "/seller");
  const { t, locale } = await getI18n();
  const o = await sellerOverview(s.company.id);
  return (
    <Container className="py-8 sm:py-10">
      <PageHeader
        eyebrow={s.company.legalName}
        title={t.seller.dashboardTitle}
        subtitle={fmt(t.seller.welcome, { name: s.user.fullName })}
        actions={
          <ButtonLink href="/seller/listings/new" variant="brand">
            <Plus className="size-4" /> {t.seller.newListing}
          </ButtonLink>
        }
      />
      <VerificationBanner status={s.company.verificationStatus} t={t} />
      <SellerNav t={t} active="/seller" counts={{ requests: o.stats.pending }} />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
        <Stat label={t.seller.activeAuctions} value={o.active.length} icon={Gavel} href="/seller/listings" />
        <Stat label={t.seller.drafts} value={o.drafts.length} icon={FilePen} href="/seller/listings" />
        <Stat label={t.seller.completed} value={o.completed.length} icon={Trophy} href="/seller/listings" />
        <Stat label={t.seller.pendingOffers} value={o.stats.pending} icon={Inbox} href="/seller/requests" accent={o.stats.pending > 0} />
        <Stat label={t.seller.totalBids} value={o.stats.total_bids} icon={Activity} />
        <Stat label={t.seller.interested} value={o.stats.interested} icon={Users} />
        <Stat label={t.seller.views} value={formatNumber(o.views, locale)} icon={Eye} />
        <Stat
          label={t.seller.conversion}
          value={o.conversion === null ? "—" : `${Math.round(o.conversion * 100)} %`}
          hint={t.seller.conversionHelp}
          icon={Percent}
        />
      </div>

      {o.needsDecision.length > 0 && (
        <Card className="mt-6 border-brand-600/50">
          <CardHeader title={t.seller.needsDecision} />
          <ul className="divide-y divide-ink-100">
            {o.needsDecision.map((l) => (
              <li key={l.id} className="flex items-center gap-4 px-5 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-ink-950">{l.title}</p>
                  <p className="text-[13px] text-ink-500">
                    {t.status.outcome[l.outcome as keyof typeof t.status.outcome]} · {formatMoney(l.current_price, locale)}
                  </p>
                </div>
                <ButtonLink href={`/seller/listings/${l.id}`} variant="brand" size="sm">
                  {t.seller.manage} <ArrowRight className="size-3.5" />
                </ButtonLink>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Card>
          <CardHeader
            title={t.seller.activeAuctions}
            action={<Link href="/seller/listings" className="text-[13px] font-medium text-ink-600 hover:text-ink-950">{t.common.viewAll}</Link>}
          />
          {o.active.length + o.fixedActive.length === 0 ? (
            <EmptyState className="m-4 border-0" icon={Gavel} title={t.seller.noListings} action={<ButtonLink href="/seller/listings/new">{t.seller.newListing}</ButtonLink>} />
          ) : (
            <ul className="divide-y divide-ink-100">
              {[...o.active, ...o.fixedActive].map((l) => (
                <li key={l.id}>
                  <Link href={`/seller/listings/${l.id}`} className="flex items-center gap-4 px-5 py-3 hover:bg-ink-50/70">
                    <div className="relative aspect-[4/3] w-20 shrink-0 overflow-hidden rounded-md bg-ink-100">
                      {l.image_url && <Image src={l.image_url} alt="" fill sizes="80px" className="object-cover" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14.5px] font-semibold text-ink-950">{l.title}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-ink-500">
                        <Badge tone={l.sale_type === "AUCTION" ? "dark" : "brand"}>{t.saleTypes[l.sale_type as "AUCTION" | "FIXED_PRICE"]}</Badge>
                        {l.sale_type === "AUCTION" && l.ends_at && (
                          <span>
                            {t.market.endsIn} <Countdown to={l.ends_at} endedLabel={t.market.ended} compact className="font-medium text-ink-800" />
                          </span>
                        )}
                        <span className="num">{fmt(t.machine.views, { count: l.view_count })}</span>
                        {l.open_requests > 0 && <Badge tone="warning">{l.open_requests} {t.nav.requests}</Badge>}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="num font-display text-[17px] font-bold text-ink-950">
                        {formatMoney(l.sale_type === "AUCTION" ? (l.current_price ?? l.starting_price) : l.fixed_price, locale)}
                      </p>
                      {l.sale_type === "AUCTION" && <p className="num text-[12px] text-ink-500">{fmt(t.market.bids, { count: l.bid_count })}</p>}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title={t.seller.recentActivity} />
          {o.activity.length === 0 ? (
            <p className="px-5 py-6 text-sm text-ink-500">{t.seller.noActivity}</p>
          ) : (
            <ol className="relative space-y-0 px-5 py-3">
              {o.activity.map((a, i) => (
                <li key={i} className="relative flex gap-3 pb-4 last:pb-1">
                  <span className="relative z-10 mt-1 size-2.5 shrink-0 rounded-full bg-brand ring-4 ring-white" />
                  {i < o.activity.length - 1 && <span className="absolute top-3 left-[4.5px] h-full w-px bg-ink-150" />}
                  <Link href={`/seller/listings/${a.machinery_id}`} className="min-w-0 hover:underline">
                    <p className="text-[13.5px] text-ink-800">
                      {fmt(t.seller.activity[a.kind as "bid" | "request" | "message"], {
                        company: a.company,
                        machine: a.machine.split(" — ")[0],
                        amount: a.amount ? formatMoney(a.amount, locale) : "",
                      })}
                    </p>
                    <p className="text-[11.5px] text-ink-400">{formatDateTime(a.at, locale)}</p>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>
    </Container>
  );
}
