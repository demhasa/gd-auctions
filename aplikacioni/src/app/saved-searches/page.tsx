import type { Metadata } from "next";
import { desc, eq } from "drizzle-orm";
import { Bell, BellOff, BookmarkCheck, Search, Trash2 } from "lucide-react";
import { db } from "@/lib/db";
import { machineryCategories, savedSearches } from "@/lib/db/schema";
import { requireCompanyPage } from "@/lib/auth/guards";
import { getI18n } from "@/lib/i18n";
import { fmt } from "@/lib/i18n/format";
import { filtersToQuery } from "@/lib/services/search";
import { formatDateTime } from "@/lib/time";
import { deleteSavedSearch, toggleSavedSearchNotify } from "@/lib/actions/buyer";
import { ActionButton } from "@/components/client/forms";
import { Badge, ButtonLink, Card, Container, EmptyState, PageHeader } from "@/components/ui";
import { BuyerNav } from "../buyer/nav";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.savedSearches.title };
}

export default async function SavedSearchesPage() {
  const s = await requireCompanyPage("BUYER", "/saved-searches");
  const { t, locale } = await getI18n();
  const [list, cats] = await Promise.all([
    db.select().from(savedSearches).where(eq(savedSearches.userId, s.user.id)).orderBy(desc(savedSearches.createdAt)),
    db.select().from(machineryCategories),
  ]);
  const catName = new Map(cats.map((c) => [c.slug, locale === "de" ? c.nameDe : c.nameEn]));
  return (
    <Container className="py-8 sm:py-10">
      <PageHeader eyebrow={s.company.legalName} title={t.savedSearches.title} subtitle={t.savedSearches.subtitle} />
      <BuyerNav t={t} active="/saved-searches" />
      {list.length === 0 ? (
        <EmptyState icon={BookmarkCheck} title={t.savedSearches.empty} action={<ButtonLink href="/marketplace">{t.market.title}</ButtonLink>} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {list.map((ss) => {
            const f = ss.filters;
            const chips = [
              f.q && `"${f.q}"`,
              f.category && catName.get(f.category),
              f.manufacturer,
              f.model,
              (f.yearMin || f.yearMax) && `${t.market.year}: ${f.yearMin ?? "…"}–${f.yearMax ?? "…"}`,
              f.hoursMax && `≤ ${f.hoursMax} ${t.common.hours}`,
              (f.priceMin || f.priceMax) && `€ ${f.priceMin ?? "…"}–${f.priceMax ?? "…"}`,
              f.location,
              f.condition && t.conditions[f.condition as keyof typeof t.conditions],
              f.saleType && t.saleTypes[f.saleType],
              f.verifiedOnly && t.market.verifiedOnly,
              f.inspectionOnly && t.market.inspectionOnly,
            ].filter(Boolean) as string[];
            return (
              <Card key={ss.id} className="flex flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <p className="font-display text-[17px] font-bold text-ink-950">{ss.name}</p>
                  <Badge tone={ss.notify ? "success" : "neutral"}>
                    {ss.notify ? <Bell className="size-3" /> : <BellOff className="size-3" />} {t.savedSearches.notify}
                  </Badge>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {chips.map((c) => <Badge key={c}>{c}</Badge>)}
                </div>
                <p className="mt-3 text-[12.5px] text-ink-500">
                  {ss.lastMatchedAt ? fmt(t.savedSearches.lastMatch, { date: formatDateTime(ss.lastMatchedAt, locale) }) : formatDateTime(ss.createdAt, locale)}
                </p>
                <div className="mt-4 flex flex-wrap gap-2 border-t border-ink-100 pt-4">
                  <ButtonLink href={`/marketplace?${filtersToQuery(f)}`} size="sm"><Search className="size-3.5" />{t.savedSearches.run}</ButtonLink>
                  <ActionButton action={toggleSavedSearchNotify} fields={{ id: ss.id }}>
                    {ss.notify ? <BellOff className="size-3.5" /> : <Bell className="size-3.5" />} {t.savedSearches.notify}
                  </ActionButton>
                  <ActionButton action={deleteSavedSearch} fields={{ id: ss.id }} variant="ghost" confirm={`${t.common.delete}?`}>
                    <Trash2 className="size-3.5 text-danger" /> {t.common.delete}
                  </ActionButton>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </Container>
  );
}
