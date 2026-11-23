import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { and, eq, sql } from "drizzle-orm";
import { Globe, MapPin } from "lucide-react";
import { db } from "@/lib/db";
import { companies, machinery } from "@/lib/db/schema";
import { getI18n } from "@/lib/i18n";
import { formatDate } from "@/lib/time";
import { machineCardsByIds } from "@/lib/services/search";
import { MachineCard } from "@/components/machine-card";
import { Badge, Card, CompanyAvatar, Container, EmptyState, VerifiedBadge } from "@/components/ui";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const [c] = await db.select({ name: companies.legalName }).from(companies).where(eq(companies.slug, slug));
  return c ? { title: c.name } : {};
}

/** Public company profile. Direct contact details are intentionally NOT shown here. */
export default async function CompanyProfilePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { t, locale } = await getI18n();
  const [c] = await db.select().from(companies).where(eq(companies.slug, slug.slice(0, 80)));
  if (!c || c.verificationStatus === "SUSPENDED") notFound();
  const [ids, [{ sold }]] = await Promise.all([
    db.select({ id: machinery.id }).from(machinery).where(and(eq(machinery.sellerCompanyId, c.id), eq(machinery.status, "ACTIVE"))),
    db.execute<{ sold: number }>(sql`select count(*)::int as sold from transactions where seller_company_id = ${c.id} and status = 'COMPLETED'`).then((r) => r.rows),
  ]);
  const cards = await machineCardsByIds(ids.map((r) => r.id));
  return (
    <Container className="py-8 sm:py-10">
      <Card className="overflow-hidden">
        <div className="hazard h-2" />
        <div className="flex flex-col gap-6 p-6 sm:flex-row sm:items-center sm:p-8">
          <CompanyAvatar name={c.legalName} logoUrl={c.logoUrl} size={80} />
          <div className="min-w-0 flex-1">
            <h1 className="text-[26px] font-extrabold text-ink-950">{c.legalName}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-ink-600">
              <span className="inline-flex items-center gap-1.5"><MapPin className="size-4" />{c.postalCode} {c.city}, {c.country}</span>
              {c.website && <a href={c.website} rel="noopener noreferrer nofollow" target="_blank" className="inline-flex items-center gap-1.5 hover:underline"><Globe className="size-4" />{c.website.replace(/^https?:\/\//, "")}</a>}
              <span>{t.company.since} {formatDate(c.createdAt, locale)}</span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {c.verificationStatus === "VERIFIED" ? <VerifiedBadge label={t.trust.verified} title={t.trust.verifiedHelp} /> : <Badge tone="warning">{t.trust.notVerified}</Badge>}
              {sold >= 3 && <Badge tone="brand">{t.trust.established}</Badge>}
              {c.isDemo && <Badge tone="neutral">{t.common.demoAccount}</Badge>}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 text-center">
            <div className="rounded-xl bg-ink-50 px-4 py-3"><p className="num font-display text-2xl font-bold">{cards.length}</p><p className="text-[12px] text-ink-500">{t.company.listings}</p></div>
            <div className="rounded-xl bg-ink-50 px-4 py-3"><p className="num font-display text-2xl font-bold">{sold}</p><p className="text-[12px] text-ink-500">{t.company.sales}</p></div>
          </div>
        </div>
        {c.description && <p className="border-t border-ink-100 px-6 py-5 text-[15px] leading-relaxed text-ink-700 sm:px-8">{c.description}</p>}
      </Card>
      <h2 className="mt-10 mb-5 text-[22px] font-bold text-ink-950">{t.company.listings}</h2>
      {cards.length === 0 ? (
        <EmptyState title={t.market.noResults} />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{cards.map((card) => <MachineCard key={card.id} card={card} t={t} locale={locale} />)}</div>
      )}
    </Container>
  );
}
