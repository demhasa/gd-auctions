import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Bell, Eye, Gavel, Heart, ShoppingCart, Trophy, TrendingDown } from "lucide-react";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { notifications } from "@/lib/db/schema";
import { requireCompanyPage } from "@/lib/auth/guards";
import { getI18n } from "@/lib/i18n";
import { fmt } from "@/lib/i18n/format";
import { buyerOverview } from "@/lib/services/dashboards";
import { renderNotification } from "@/lib/services/notifications";
import { formatDateTime } from "@/lib/time";
import { BidRow } from "@/components/bid-row";
import { MachineCard } from "@/components/machine-card";
import { VerificationBanner } from "@/components/verification-banner";
import { CompareBar } from "@/components/client/compare";
import { Card, CardHeader, Container, EmptyState, PageHeader, Stat, ButtonLink } from "@/components/ui";
import { BuyerNav } from "./nav";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.buyer.dashboardTitle };
}

export default async function BuyerDashboard() {
  const s = await requireCompanyPage("BUYER", "/buyer");
  const { t, locale } = await getI18n();
  const o = await buyerOverview(s.company.id, s.user.id);
  const notes = await db
    .select()
    .from(notifications)
    .where(and(eq(notifications.userId, s.user.id)))
    .orderBy(desc(notifications.createdAt))
    .limit(5);
  const openRequests = o.requests.filter((r) => ["PENDING", "INFO_REQUESTED", "ACCEPTED"].includes(r.status));

  return (
    <Container className="py-8 sm:py-10">
      <PageHeader
        eyebrow={s.company.legalName}
        title={t.buyer.dashboardTitle}
        subtitle={fmt(t.seller.welcome, { name: s.user.fullName })}
        actions={<ButtonLink href="/marketplace" variant="brand">{t.landing.ctaBrowse} <ArrowRight className="size-4" /></ButtonLink>}
      />
      <VerificationBanner status={s.company.verificationStatus} t={t} />
      <BuyerNav t={t} active="/buyer" counts={{ bids: o.activeBids.length, requests: openRequests.length }} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <Stat label={t.buyer.activeBids} value={o.activeBids.length} icon={Gavel} href="/buyer/bids" />
        <Stat label={t.buyer.outbid} value={o.outbid.length} icon={TrendingDown} href="/buyer/bids" accent={o.outbid.length > 0} />
        <Stat label={t.buyer.won} value={o.won.length} icon={Trophy} href="/buyer/bids" />
        <Stat label={t.buyer.watched} value={o.watched.length} icon={Eye} href="/buyer/watchlist" />
        <Stat label={t.buyer.favorites} value={o.favorites.length} icon={Heart} href="/buyer/favorites" />
        <Stat label={t.buyer.purchaseRequests} value={openRequests.length} icon={ShoppingCart} href="/buyer/purchases" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card>
          <CardHeader title={t.buyer.activeBids} action={<Link href="/buyer/bids" className="text-[13px] font-medium text-ink-600 hover:text-ink-950">{t.common.viewAll}</Link>} />
          <div className="divide-y divide-ink-100 px-4">
            {o.activeBids.length === 0 && o.won.length === 0 ? (
              <EmptyState className="my-4 border-0" icon={Gavel} title={t.buyer.noBids} action={<ButtonLink href="/marketplace?saleType=AUCTION" variant="secondary">{t.nav.auctions}</ButtonLink>} />
            ) : (
              [...o.activeBids, ...o.won].slice(0, 6).map((r) => <BidRow key={r.auction_id} row={r} t={t} locale={locale} />)
            )}
          </div>
        </Card>
        <Card>
          <CardHeader title={t.nav.notifications} action={<Link href="/notifications" className="text-[13px] font-medium text-ink-600 hover:text-ink-950">{t.common.viewAll}</Link>} />
          <ul className="divide-y divide-ink-100">
            {notes.length === 0 && <li className="px-5 py-6 text-sm text-ink-500">{t.notifications.empty}</li>}
            {notes.map((n) => {
              const r = renderNotification(n.type, n.params, locale);
              return (
                <li key={n.id}>
                  <Link href={n.link ?? "/notifications"} className="flex gap-3 px-5 py-3 hover:bg-ink-50">
                    <Bell className={n.readAt ? "mt-0.5 size-4 shrink-0 text-ink-300" : "mt-0.5 size-4 shrink-0 text-brand-700"} />
                    <div className="min-w-0">
                      <p className={n.readAt ? "text-[13.5px] text-ink-700" : "text-[13.5px] font-semibold text-ink-950"}>{r.title}</p>
                      <p className="truncate text-[12.5px] text-ink-500">{r.body}</p>
                      <p className="mt-0.5 text-[11.5px] text-ink-400">{formatDateTime(n.createdAt, locale)}</p>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      {o.watched.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-4 text-[20px] font-bold text-ink-950">{t.buyer.watched}</h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {o.watched.slice(0, 4).map((c) => (
              <MachineCard key={c.id} card={c} t={t} locale={locale} />
            ))}
          </div>
        </section>
      )}
      <section className="mt-10">
        <h2 className="mb-4 text-[20px] font-bold text-ink-950">{t.buyer.recentlyViewed}</h2>
        {o.recent.length === 0 ? (
          <p className="text-sm text-ink-500">{t.buyer.noRecent}</p>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {o.recent.slice(0, 4).map((c) => (
              <MachineCard key={c.id} card={c} t={t} locale={locale} />
            ))}
          </div>
        )}
      </section>
      <CompareBar />
    </Container>
  );
}
