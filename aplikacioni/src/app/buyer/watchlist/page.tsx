import type { Metadata } from "next";
import { Eye } from "lucide-react";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { requireCompanyPage } from "@/lib/auth/guards";
import { getI18n } from "@/lib/i18n";
import { machineCardsByIds } from "@/lib/services/search";
import { MachineCard } from "@/components/machine-card";
import { CompareBar } from "@/components/client/compare";
import { ButtonLink, Container, EmptyState, PageHeader } from "@/components/ui";
import { BuyerNav } from "../nav";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.buyer.watched };
}

export default async function WatchlistPage() {
  const s = await requireCompanyPage("BUYER", "/buyer/watchlist");
  const { t, locale } = await getI18n();
  const rows = await db.execute<{ machinery_id: string }>(sql`
    select a.machinery_id from watched_auctions w join auctions a on a.id = w.auction_id
    where w.user_id = ${s.user.id} order by (a.status = 'ACTIVE') desc, a.ends_at asc`);
  const cards = await machineCardsByIds(rows.rows.map((r) => r.machinery_id));
  return (
    <Container className="py-8 sm:py-10">
      <PageHeader eyebrow={s.company.legalName} title={t.buyer.watched} />
      <BuyerNav t={t} active="/buyer/watchlist" />
      {cards.length === 0 ? (
        <EmptyState icon={Eye} title={t.buyer.noWatched} action={<ButtonLink href="/marketplace?saleType=AUCTION">{t.nav.auctions}</ButtonLink>} />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {cards.map((c) => (
            <MachineCard key={c.id} card={c} t={t} locale={locale} />
          ))}
        </div>
      )}
      <CompareBar />
    </Container>
  );
}
