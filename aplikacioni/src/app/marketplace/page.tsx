import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { inArray, and, eq } from "drizzle-orm";
import { BookmarkPlus, LayoutGrid, List, SearchX, SlidersHorizontal } from "lucide-react";
import { db } from "@/lib/db";
import { favorites } from "@/lib/db/schema";
import { getSession } from "@/lib/auth/session";
import { browseBlock } from "@/lib/access";
import { getI18n } from "@/lib/i18n";
import { after } from "next/server";
import { maybeSweepExpired } from "@/lib/auctions/engine";
import { fmt } from "@/lib/i18n/format";
import { facetOptions, filtersToQuery, parseFilters, searchMachinery, SORTS } from "@/lib/services/search";
import { CONDITIONS } from "@/lib/db/schema";
import { saveSearch } from "@/lib/actions/buyer";
import { MachineCard } from "@/components/machine-card";
import { AutoSubmitSelect } from "@/components/client/auto-submit";
import { CompareBar } from "@/components/client/compare";
import { ActionForm, SubmitButton } from "@/components/client/forms";
import { Alert, ButtonLink, Checkbox, Container, EmptyState, Input, Label, Select, buttonClass, cn } from "@/components/ui";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.market.title };
}

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function MarketplacePage({ searchParams }: { searchParams: SP }) {
  const params = await searchParams;
  const [{ t, locale }, session] = await Promise.all([getI18n(), getSession()]);
  const block = await browseBlock(session);
  if (block === "LOGIN") redirect("/login?next=/marketplace");
  if (block === "VERIFY") {
    return (
      <Container className="py-12">
        <Alert tone="warning" title={t.market.title} action={<ButtonLink href="/verification">{t.seller.verifyNow}</ButtonLink>}>
          {t.market.browseLockedUnverified}
        </Alert>
      </Container>
    );
  }

  after(maybeSweepExpired);
  const { filters, sort, page } = parseFilters(params);
  const view = params.view === "list" ? "list" : "grid";
  const [result, facets] = await Promise.all([searchMachinery(filters, sort, page), facetOptions()]);
  const favIds = new Set<string>();
  if (session && result.items.length) {
    const rows = await db
      .select({ id: favorites.machineryId })
      .from(favorites)
      .where(and(eq(favorites.userId, session.user.id), inArray(favorites.machineryId, result.items.map((i) => i.id))));
    rows.forEach((r) => favIds.add(r.id));
  }
  const activeCount = Object.values(filters).filter((v) => v !== undefined && v !== "").length;
  const query = filtersToQuery(filters);
  const pageHref = (p: number) => `/marketplace?${filtersToQuery(filters, { sort, view, page: p })}`;
  const isBuyer = session?.company?.role === "BUYER";

  const filterForm = (
    <form action="/marketplace" className="space-y-5">
      <input type="hidden" name="sort" value={sort} />
      <input type="hidden" name="view" value={view} />
      <div>
        <Label htmlFor="f-q">{t.common.search}</Label>
        <Input id="f-q" name="q" defaultValue={filters.q} placeholder={t.market.searchPlaceholder} />
      </div>
      <div>
        <Label htmlFor="f-category">{t.market.category}</Label>
        <Select id="f-category" name="category" defaultValue={filters.category ?? ""}>
          <option value="">{t.market.allCategories}</option>
          {facets.categories.map((c) => (
            <option key={c.slug} value={c.slug}>
              {locale === "de" ? c.name_de : c.name_en} ({c.n})
            </option>
          ))}
        </Select>
      </div>
      <div>
        <Label htmlFor="f-manufacturer">{t.market.manufacturer}</Label>
        <Select id="f-manufacturer" name="manufacturer" defaultValue={filters.manufacturer ?? ""}>
          <option value="">{t.market.allManufacturers}</option>
          {facets.manufacturers.map((m) => (
            <option key={m.manufacturer} value={m.manufacturer}>
              {m.manufacturer} ({m.n})
            </option>
          ))}
        </Select>
      </div>
      <div>
        <Label htmlFor="f-model">{t.market.model}</Label>
        <Input id="f-model" name="model" defaultValue={filters.model} placeholder="R 936, 320, TGS…" />
      </div>
      <fieldset>
        <legend className="mb-1.5 text-[13px] font-semibold text-ink-800">{t.market.year}</legend>
        <div className="grid grid-cols-2 gap-2">
          <Input name="yearMin" inputMode="numeric" aria-label={`${t.market.year} ${t.market.from}`} placeholder={t.market.from} defaultValue={filters.yearMin} />
          <Input name="yearMax" inputMode="numeric" aria-label={`${t.market.year} ${t.market.to}`} placeholder={t.market.to} defaultValue={filters.yearMax} />
        </div>
      </fieldset>
      <div>
        <Label htmlFor="f-hours">{t.market.hoursMax}</Label>
        <Input id="f-hours" name="hoursMax" inputMode="numeric" defaultValue={filters.hoursMax} placeholder="10000" />
      </div>
      <fieldset>
        <legend className="mb-1.5 text-[13px] font-semibold text-ink-800">{t.market.price}</legend>
        <div className="grid grid-cols-2 gap-2">
          <Input name="priceMin" inputMode="numeric" aria-label={`${t.market.price} ${t.market.from}`} placeholder={t.market.from} defaultValue={filters.priceMin} />
          <Input name="priceMax" inputMode="numeric" aria-label={`${t.market.price} ${t.market.to}`} placeholder={t.market.to} defaultValue={filters.priceMax} />
        </div>
      </fieldset>
      <div>
        <Label htmlFor="f-location">{t.market.location}</Label>
        <Input id="f-location" name="location" defaultValue={filters.location} placeholder={t.market.locationPlaceholder} />
      </div>
      <div>
        <Label htmlFor="f-condition">{t.market.condition}</Label>
        <Select id="f-condition" name="condition" defaultValue={filters.condition ?? ""}>
          <option value="">{t.market.anyCondition}</option>
          {CONDITIONS.map((c) => (
            <option key={c} value={c}>
              {t.conditions[c]}
            </option>
          ))}
        </Select>
      </div>
      <div>
        <Label htmlFor="f-saleType">{t.market.saleType}</Label>
        <Select id="f-saleType" name="saleType" defaultValue={filters.saleType ?? ""}>
          <option value="">{t.market.anySaleType}</option>
          <option value="AUCTION">{t.saleTypes.AUCTION}</option>
          <option value="FIXED_PRICE">{t.saleTypes.FIXED_PRICE}</option>
        </Select>
      </div>
      <div className="space-y-2.5">
        <Checkbox name="verified" value="1" defaultChecked={!!filters.verifiedOnly} label={t.market.verifiedOnly} />
        <Checkbox name="inspection" value="1" defaultChecked={!!filters.inspectionOnly} label={t.market.inspectionOnly} />
      </div>
      <div className="flex gap-2 pt-1">
        <button type="submit" className={buttonClass("primary", "md", "flex-1")}>
          {t.common.apply}
        </button>
        <Link href="/marketplace" className={buttonClass("secondary", "md")}>
          {t.common.reset}
        </Link>
      </div>
    </form>
  );

  return (
    <Container className="py-8 sm:py-10">
      <div className="flex flex-col gap-4 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[28px] font-bold text-ink-950">{t.market.title}</h1>
          <p className="mt-1 text-ink-500">{fmt(t.market.subtitle, { count: result.total })}</p>
        </div>
        <form action="/marketplace" className="flex items-center gap-2">
          {Object.entries(Object.fromEntries(new URLSearchParams(query))).map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
          <input type="hidden" name="view" value={view} />
          <label htmlFor="sort" className="text-[13px] whitespace-nowrap text-ink-500">
            {t.market.sort}
          </label>
          <AutoSubmitSelect id="sort" name="sort" defaultValue={sort} className="h-10 w-48 py-0">
            {SORTS.map((s) => (
              <option key={s} value={s}>
                {t.market.sorts[s]}
              </option>
            ))}
          </AutoSubmitSelect>
          <noscript>
            <button className={buttonClass("secondary")}>{t.common.apply}</button>
          </noscript>
          <div className="ml-1 hidden rounded-lg border border-ink-200 bg-white p-0.5 sm:flex">
            <Link
              href={`/marketplace?${filtersToQuery(filters, { sort, view: "grid" })}`}
              aria-label={t.market.grid}
              className={cn("grid size-9 place-items-center rounded-md", view === "grid" ? "bg-ink-950 text-white" : "text-ink-500 hover:bg-ink-50")}
            >
              <LayoutGrid className="size-4" />
            </Link>
            <Link
              href={`/marketplace?${filtersToQuery(filters, { sort, view: "list" })}`}
              aria-label={t.market.list}
              className={cn("grid size-9 place-items-center rounded-md", view === "list" ? "bg-ink-950 text-white" : "text-ink-500 hover:bg-ink-50")}
            >
              <List className="size-4" />
            </Link>
          </div>
        </form>
      </div>

      <div className="grid gap-8 lg:grid-cols-[280px_1fr]">
        <aside className="hidden lg:block">
          <div className="card sticky top-24 max-h-[calc(100dvh-7rem)] overflow-y-auto p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-semibold text-ink-950">
                <SlidersHorizontal className="size-4" /> {t.market.filters}
              </h2>
              {activeCount > 0 && (
                <Link href="/marketplace" className="text-[13px] font-medium text-ink-500 hover:text-ink-950">
                  {t.market.clearFilters}
                </Link>
              )}
            </div>
            {filterForm}
          </div>
        </aside>

        <div className="min-w-0">
          <details className="card mb-5 lg:hidden">
            <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 font-semibold text-ink-950 [&::-webkit-details-marker]:hidden">
              <span className="flex items-center gap-2">
                <SlidersHorizontal className="size-4" /> {t.market.filters}
                {activeCount > 0 && <span className="num rounded-full bg-brand px-2 text-[12px]">{activeCount}</span>}
              </span>
              <span className="text-[13px] font-normal text-ink-500">{t.common.showMore}</span>
            </summary>
            <div className="border-t border-ink-100 p-4">{filterForm}</div>
          </details>

          {isBuyer && activeCount > 0 && (
            <div className="card mb-5 p-4">
              <ActionForm action={saveSearch} resetOnSuccess>
                <input type="hidden" name="query" value={query} />
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <BookmarkPlus className="hidden size-5 shrink-0 text-ink-400 sm:block" />
                  <label htmlFor="ss-name" className="sr-only">
                    {t.market.saveSearchName}
                  </label>
                  <Input id="ss-name" name="name" required maxLength={80} placeholder={t.market.saveSearchName} className="sm:max-w-xs" />
                  <SubmitButton variant="secondary">{t.market.saveSearch}</SubmitButton>
                </div>
              </ActionForm>
            </div>
          )}

          {result.items.length === 0 ? (
            <EmptyState icon={SearchX} title={t.market.noResults} text={t.market.noResultsHelp} action={<ButtonLink href="/marketplace" variant="secondary">{t.market.clearFilters}</ButtonLink>} />
          ) : (
            <div className={view === "grid" ? "grid gap-5 sm:grid-cols-2 xl:grid-cols-3" : "grid gap-4"}>
              {result.items.map((card, i) => (
                <MachineCard key={card.id} card={card} t={t} locale={locale} layout={view} favorite={favIds.has(card.id)} priority={i < 3} />
              ))}
            </div>
          )}

          {result.pages > 1 && (
            <nav aria-label="Pagination" className="mt-10 flex items-center justify-center gap-3">
              {page > 1 && (
                <Link href={pageHref(page - 1)} className={buttonClass("secondary")}>
                  {t.common.previous}
                </Link>
              )}
              <span className="num text-sm text-ink-500">{fmt(t.common.page, { page, pages: result.pages })}</span>
              {page < result.pages && (
                <Link href={pageHref(page + 1)} className={buttonClass("secondary")}>
                  {t.common.next}
                </Link>
              )}
            </nav>
          )}
        </div>
      </div>
      <CompareBar />
    </Container>
  );
}
