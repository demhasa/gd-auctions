import type { Metadata } from "next";
import { Gavel } from "lucide-react";
import { requireCompanyPage } from "@/lib/auth/guards";
import { getI18n } from "@/lib/i18n";
import { buyerBids } from "@/lib/services/dashboards";
import { BidRow } from "@/components/bid-row";
import { ButtonLink, Card, CardHeader, Container, EmptyState, PageHeader } from "@/components/ui";
import { BuyerNav } from "../nav";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.buyer.bidHistoryTitle };
}

export default async function BuyerBidsPage() {
  const s = await requireCompanyPage("BUYER", "/buyer/bids");
  const { t, locale } = await getI18n();
  const bids = await buyerBids(s.company.id);
  const active = bids.filter((b) => b.status === "ACTIVE");
  const ended = bids.filter((b) => b.status !== "ACTIVE");
  return (
    <Container className="py-8 sm:py-10">
      <PageHeader eyebrow={s.company.legalName} title={t.buyer.bidHistoryTitle} />
      <BuyerNav t={t} active="/buyer/bids" counts={{ bids: active.length }} />
      {bids.length === 0 ? (
        <EmptyState icon={Gavel} title={t.buyer.noBids} action={<ButtonLink href="/marketplace?saleType=AUCTION">{t.nav.auctions}</ButtonLink>} />
      ) : (
        <div className="space-y-6">
          <Card>
            <CardHeader title={t.buyer.activeBids} />
            <div className="divide-y divide-ink-100 px-4">
              {active.length === 0 ? <p className="py-6 text-sm text-ink-500">{t.buyer.noBids}</p> : active.map((r) => <BidRow key={r.auction_id} row={r} t={t} locale={locale} />)}
            </div>
          </Card>
          {ended.length > 0 && (
            <Card>
              <CardHeader title={t.seller.completed} />
              <div className="divide-y divide-ink-100 px-4">
                {ended.map((r) => (
                  <BidRow key={r.auction_id} row={r} t={t} locale={locale} />
                ))}
              </div>
            </Card>
          )}
        </div>
      )}
    </Container>
  );
}
