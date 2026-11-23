import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { inArray } from "drizzle-orm";
import { GitCompareArrows } from "lucide-react";
import { db } from "@/lib/db";
import { machineryAttributes, machineryCategories, type AttributeDefinition } from "@/lib/db/schema";
import { getSession } from "@/lib/auth/session";
import { browseBlock } from "@/lib/access";
import { getI18n } from "@/lib/i18n";
import { machineCardsByIds } from "@/lib/services/search";
import { formatMoney } from "@/lib/money";
import { formatNumber } from "@/lib/time";
import { attributeValue } from "@/components/machine-sections";
import { phaseOf } from "@/components/machine-card";
import { CompareRemove } from "@/components/client/compare";
import { ButtonLink, Card, ConditionBadge, Container, EmptyState, PageHeader, VerifiedBadge } from "@/components/ui";
import { redirect } from "next/navigation";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.compare.title };
}

export default async function ComparePage({ searchParams }: { searchParams: Promise<{ ids?: string }> }) {
  const { ids } = await searchParams;
  const [{ t, locale }, session] = await Promise.all([getI18n(), getSession()]);
  if ((await browseBlock(session)) === "LOGIN") redirect("/login?next=/compare");
  const cards = await machineCardsByIds((ids ?? "").split(",").filter(Boolean).slice(0, 4));
  if (cards.length === 0) {
    return (
      <Container className="py-10">
        <PageHeader title={t.compare.title} subtitle={t.compare.subtitle} />
        <EmptyState icon={GitCompareArrows} title={t.compare.empty} action={<ButtonLink href="/marketplace">{t.market.title}</ButtonLink>} />
      </Container>
    );
  }
  // All category-specific attributes of the compared machines (union, in schema order).
  const [attrs, cats] = await Promise.all([
    db.select().from(machineryAttributes).where(inArray(machineryAttributes.machineryId, cards.map((c) => c.id))),
    db.select().from(machineryCategories),
  ]);
  const defs = new Map<string, AttributeDefinition>();
  for (const c of cards) {
    const cat = cats.find((x) => x.slug === c.categorySlug);
    for (const d of (cat?.attributeSchema ?? []) as AttributeDefinition[]) if (!defs.has(d.key)) defs.set(d.key, d);
  }
  const value = (id: string, key: string) => {
    const def = defs.get(key)!;
    return attributeValue(def, attrs.find((a) => a.machineryId === id && a.key === key), locale) ?? "—";
  };
  const highlight = ["operating_weight_kg", "engine_power_kw"];
  const rows: { label: string; cells: (c: (typeof cards)[number]) => React.ReactNode; strong?: boolean }[] = [
    { label: t.machine.manufacturer, cells: (c) => c.manufacturer },
    { label: t.machine.model, cells: (c) => c.model },
    { label: t.machine.category, cells: (c) => (locale === "de" ? c.categoryDe : c.categoryEn) },
    { label: t.machine.year, cells: (c) => c.year },
    {
      label: `${t.machine.hours} / ${t.machine.mileage}`,
      cells: (c) => (c.mileageKm !== null ? `${formatNumber(c.mileageKm, locale)} km` : c.operatingHours !== null ? `${formatNumber(c.operatingHours, locale)} ${t.common.hours}` : "—"),
    },
    { label: t.market.condition, cells: (c) => <ConditionBadge condition={c.condition} label={t.conditions[c.condition as keyof typeof t.conditions]} /> },
    { label: t.compare.weight, cells: (c) => value(c.id, "operating_weight_kg"), strong: true },
    { label: t.compare.enginePower, cells: (c) => value(c.id, "engine_power_kw"), strong: true },
    {
      label: t.compare.price,
      cells: (c) => <span className="num font-display text-[17px] font-bold">{formatMoney(c.saleType === "AUCTION" ? (c.currentPrice ?? c.startingPrice) : c.fixedPrice, locale)}</span>,
      strong: true,
    },
    { label: t.market.location, cells: (c) => `${c.locationCity}, ${c.country}` },
    {
      label: t.compare.auctionStatus,
      cells: (c) => {
        const phase = phaseOf(c);
        return c.saleType === "AUCTION" ? (phase ? t.status.auction[phase] : t.market.ended) : t.saleTypes.FIXED_PRICE;
      },
    },
    { label: t.machine.seller, cells: (c) => <span className="flex flex-col gap-1">{c.sellerName}{c.sellerVerified && <VerifiedBadge label={t.trust.verified} />}</span> },
    { label: t.inspection.title, cells: (c) => (c.inspectionSource ? (c.inspectionSource === "INDEPENDENT" && c.inspectionConfirmed ? t.inspection.sourceIndependent : t.inspection.sourceSeller) : "—") },
    ...[...defs.values()]
      .filter((d) => !highlight.includes(d.key))
      .map((d) => ({ label: `${locale === "de" ? d.labelDe : d.labelEn}`, cells: (c: (typeof cards)[number]) => value(c.id, d.key) })),
  ];
  return (
    <Container className="py-8 sm:py-10">
      <PageHeader title={t.compare.title} subtitle={t.compare.subtitle} />
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[720px] table-fixed text-[14px]">
          <thead>
            <tr>
              <th className="w-48 bg-ink-50 p-4 text-left text-[12px] font-semibold tracking-wide text-ink-500 uppercase">{t.compare.attribute}</th>
              {cards.map((c) => (
                <th key={c.id} className="p-4 text-left align-top font-normal">
                  <Link href={`/machines/${c.id}`} className="block">
                    <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-ink-100">
                      {c.imageUrl && <Image src={c.imageUrl} alt="" fill sizes="240px" className="object-cover" />}
                    </div>
                    <p className="mt-2 line-clamp-2 font-semibold text-ink-950 hover:underline">{c.title}</p>
                  </Link>
                  <div className="mt-1"><CompareRemove id={c.id} label={t.compare.removeOne} /></div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-100">
            {rows.map((r) => (
              <tr key={r.label} className={r.strong ? "bg-brand-50/50" : ""}>
                <th scope="row" className="bg-ink-50 px-4 py-3 text-left text-[13px] font-medium text-ink-600">{r.label}</th>
                {cards.map((c) => (
                  <td key={c.id} className="num px-4 py-3 text-ink-900">{r.cells(c)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </Container>
  );
}
