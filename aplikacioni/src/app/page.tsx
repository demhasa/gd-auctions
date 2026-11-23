import Image from "next/image";
import Link from "next/link";
import { sql } from "drizzle-orm";
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  ClipboardCheck,
  FileSearch,
  Gavel,
  History,
  Lock,
  Radar,
  Search,
  ShieldCheck,
  Timer,
} from "lucide-react";
import { db } from "@/lib/db";
import { getI18n } from "@/lib/i18n";
import { after } from "next/server";
import { maybeSweepExpired } from "@/lib/auctions/engine";
import { fmt } from "@/lib/i18n/format";
import { facetOptions, searchMachinery } from "@/lib/services/search";
import { formatNumber } from "@/lib/time";
import { MachineCard } from "@/components/machine-card";
import { CompareBar } from "@/components/client/compare";
import { ButtonLink, Container } from "@/components/ui";

const CATEGORY_IMAGES: Record<string, string> = {
  "crawler-excavators": "/images/machines/liebherr-r936-2.jpg",
  "compact-excavators": "/images/machines/takeuchi-tb290-1.jpg",
  "wheel-loaders": "/images/machines/liebherr-l566-1.jpg",
  "tipper-trucks": "/images/machines/man-tgs-3.jpg",
  "tractor-units": "/images/machines/daf-xf-1.jpg",
  rollers: "/images/machines/bomag-bw213-2.jpg",
  "cold-milling": "/images/machines/wirtgen-w210-2.jpg",
  other: "/images/machines/cat-320-2.jpg",
};

async function stats() {
  const r = await db.execute<{ listings: number; auctions: number; companies: number }>(sql`
    select
      (select count(*)::int from machinery m left join auctions a on a.machinery_id = m.id and a.status = 'ACTIVE'
        where m.status = 'ACTIVE' and (m.sale_type = 'FIXED_PRICE' or a.id is not null)) as listings,
      (select count(*)::int from auctions where status = 'ACTIVE' and starts_at <= now() and ends_at > now()) as auctions,
      (select count(*)::int from companies where verification_status = 'VERIFIED') as companies`);
  return r.rows[0];
}

export default async function LandingPage() {
  const { t, locale } = await getI18n();
  after(maybeSweepExpired);
  const [featured, facets, counts] = await Promise.all([
    searchMachinery({ saleType: "AUCTION" }, "ending", 1, 4),
    facetOptions(),
    stats(),
  ]);

  return (
    <>
      {/* ───────── hero ───────── */}
      <section className="relative isolate overflow-hidden bg-ink-950 text-white">
        <Image
          src="/images/machines/hero-site-1.jpg"
          alt=""
          fill
          priority
          sizes="100vw"
          className="-z-10 object-cover object-[60%_40%] opacity-55"
        />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-ink-950 via-ink-950/85 to-ink-950/20" />
        <div className="absolute inset-x-0 bottom-0 -z-10 h-40 bg-gradient-to-t from-ink-950 to-transparent" />
        <Container className="pt-16 pb-14 sm:pt-24 sm:pb-20">
          <div className="max-w-2xl animate-[fade-up_0.5s_ease-out_both]">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[12px] font-semibold tracking-wide text-brand backdrop-blur">
              <span className="size-1.5 rounded-full bg-brand" />
              {t.landing.eyebrow}
            </p>
            <h1 className="mt-5 text-[38px] leading-[1.05] font-extrabold sm:text-[56px]" style={{ fontVariationSettings: '"wdth" 85' }}>
              {t.landing.heroTitle}
            </h1>
            <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-ink-300">{t.landing.heroText}</p>
            <form action="/marketplace" className="mt-8 flex max-w-xl items-center gap-2 rounded-xl bg-white p-1.5 shadow-[var(--shadow-lift)]">
              <Search className="ml-3 size-5 shrink-0 text-ink-400" aria-hidden />
              <label htmlFor="hero-q" className="sr-only">
                {t.common.search}
              </label>
              <input
                id="hero-q"
                name="q"
                placeholder={t.landing.searchPlaceholder}
                className="h-11 min-w-0 flex-1 bg-transparent text-[15px] text-ink-950 outline-none placeholder:text-ink-400"
              />
              <button type="submit" className="h-11 rounded-lg bg-brand px-5 text-sm font-semibold text-ink-950 transition hover:bg-brand-600">
                {t.common.search}
              </button>
            </form>
            <div className="mt-6 flex flex-wrap gap-3">
              <ButtonLink href="/marketplace" variant="brand" size="lg">
                {t.landing.ctaBrowse} <ArrowRight className="size-4" />
              </ButtonLink>
              <ButtonLink href="/register" variant="outline" size="lg">
                {t.landing.ctaSell}
              </ButtonLink>
              <ButtonLink href="/demo" variant="outline" size="lg" className="border-brand/40 text-brand">
                {t.auth.tryDemo}
              </ButtonLink>
            </div>
          </div>
          <dl className="mt-14 grid max-w-2xl grid-cols-3 gap-px overflow-hidden rounded-xl border border-white/10 bg-white/10">
            {[
              [t.landing.statsListings, counts.listings],
              [t.landing.statsAuctions, counts.auctions],
              [t.landing.statsCompanies, counts.companies],
            ].map(([label, value]) => (
              <div key={label as string} className="bg-ink-950/70 px-4 py-4 backdrop-blur sm:px-6">
                <dt className="text-[12px] text-ink-400">{label}</dt>
                <dd className="num mt-1 font-display text-[28px] font-bold text-white">{formatNumber(value as number, locale)}</dd>
              </div>
            ))}
          </dl>
        </Container>
      </section>

      {/* ───────── featured auctions ───────── */}
      <section className="py-16 sm:py-20">
        <Container>
          <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="eyebrow">{t.nav.auctions}</p>
              <h2 className="mt-2 text-[28px] font-bold text-ink-950 sm:text-[34px]">{t.landing.featured}</h2>
              <p className="mt-2 max-w-xl text-ink-500">{t.landing.featuredText}</p>
            </div>
            <Link href="/marketplace?saleType=AUCTION&sort=ending" className="link inline-flex items-center gap-1 text-sm">
              {t.common.viewAll} <ArrowRight className="size-4" />
            </Link>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {featured.items.map((card, i) => (
              <MachineCard key={card.id} card={card} t={t} locale={locale} priority={i < 2} />
            ))}
          </div>
        </Container>
      </section>

      {/* ───────── categories ───────── */}
      <section className="pb-16 sm:pb-20">
        <Container>
          <h2 className="mb-6 text-[24px] font-bold text-ink-950">{t.landing.categories}</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {facets.categories.map((c) => (
              <Link
                key={c.slug}
                href={`/marketplace?category=${c.slug}`}
                className="group relative isolate flex aspect-[5/4] items-end overflow-hidden rounded-xl bg-ink-900 p-4 text-white"
              >
                {CATEGORY_IMAGES[c.slug] && (
                  <Image
                    src={CATEGORY_IMAGES[c.slug]}
                    alt=""
                    fill
                    sizes="(min-width: 640px) 25vw, 50vw"
                    className="-z-10 object-cover opacity-70 transition duration-500 group-hover:scale-105 group-hover:opacity-80"
                  />
                )}
                <div className="absolute inset-0 -z-10 bg-gradient-to-t from-ink-950/90 via-ink-950/30 to-transparent" />
                <div>
                  <p className="font-display text-[15.5px] leading-tight font-bold">{locale === "de" ? c.name_de : c.name_en}</p>
                  <p className="num mt-0.5 text-[12px] text-ink-300">
                    {c.n} {t.landing.statsListings.toLowerCase()}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </Container>
      </section>

      {/* ───────── how it works ───────── */}
      <section id="how" className="scroll-mt-20 border-y border-ink-150 bg-white py-16 sm:py-20">
        <Container>
          <p className="eyebrow">{t.nav.howItWorks}</p>
          <h2 className="mt-2 text-[28px] font-bold text-ink-950 sm:text-[34px]">{t.landing.howTitle}</h2>
          <ol className="mt-10 grid gap-6 md:grid-cols-4">
            {t.landing.how.map((step, i) => (
              <li key={step.title} className="relative">
                <div className="flex items-center gap-3">
                  <span className="num grid size-10 place-items-center rounded-lg bg-ink-950 font-display text-[15px] font-bold text-brand">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  {i < 3 && <span className="hidden h-px flex-1 bg-ink-200 md:block" />}
                </div>
                <h3 className="mt-4 text-[17px] font-bold text-ink-950">{step.title}</h3>
                <p className="mt-1.5 text-[14.5px] leading-relaxed text-ink-500">{step.text}</p>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      {/* ───────── seller / buyer benefits ───────── */}
      <section className="py-16 sm:py-20">
        <Container className="grid gap-6 lg:grid-cols-2">
          {[
            { title: t.landing.sellerTitle, points: t.landing.sellerPoints, Icon: Building2, cta: { href: "/register", label: t.landing.ctaSell }, dark: true },
            { title: t.landing.buyerTitle, points: t.landing.buyerPoints, Icon: Search, cta: { href: "/marketplace", label: t.landing.ctaBrowse }, dark: false },
          ].map(({ title, points, Icon, cta, dark }) => (
            <div key={title} className={dark ? "rounded-2xl bg-ink-950 p-8 text-white sm:p-10" : "card p-8 sm:p-10"}>
              <div className={dark ? "grid size-11 place-items-center rounded-xl bg-brand text-ink-950" : "grid size-11 place-items-center rounded-xl bg-ink-950 text-brand"}>
                <Icon className="size-5" />
              </div>
              <h2 className={dark ? "mt-5 text-[26px] font-bold" : "mt-5 text-[26px] font-bold text-ink-950"}>{title}</h2>
              <ul className="mt-6 space-y-3.5">
                {points.map((p) => (
                  <li key={p} className={dark ? "flex gap-3 text-[15px] text-ink-200" : "flex gap-3 text-[15px] text-ink-700"}>
                    <BadgeCheck className="mt-0.5 size-5 shrink-0 text-brand" aria-hidden />
                    {p}
                  </li>
                ))}
              </ul>
              <ButtonLink href={cta.href} variant={dark ? "brand" : "primary"} className="mt-8">
                {cta.label} <ArrowRight className="size-4" />
              </ButtonLink>
            </div>
          ))}
        </Container>
      </section>

      {/* ───────── verification & inspection ───────── */}
      <section className="pb-16 sm:pb-20">
        <Container className="grid gap-6 lg:grid-cols-2">
          <div className="card overflow-hidden">
            <div className="border-b border-ink-100 bg-ink-50 p-6">
              <div className="flex items-center gap-3 rounded-xl border border-ink-150 bg-white p-4 shadow-sm">
                <ShieldCheck className="size-9 text-success" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-ink-950">Muster Maschinenhandel GmbH</p>
                  <p className="text-[13px] text-ink-500">USt-IdNr. · Handelsregister · VIES</p>
                </div>
                <span className="rounded-full bg-success-50 px-2.5 py-1 text-[12px] font-semibold text-success ring-1 ring-success/20">
                  {t.trust.verified}
                </span>
              </div>
            </div>
            <div className="p-7">
              <h2 className="text-[22px] font-bold text-ink-950">{t.landing.verificationTitle}</h2>
              <p className="mt-3 leading-relaxed text-ink-600">{t.landing.verificationText}</p>
            </div>
          </div>
          <div className="card overflow-hidden">
            <div className="grid grid-cols-2 gap-2 border-b border-ink-100 bg-ink-50 p-6 text-[13px]">
              {(["ENGINE", "HYDRAULICS", "UNDERCARRIAGE", "HOURS_EVIDENCE"] as const).map((k, i) => (
                <div key={k} className="flex items-center justify-between rounded-lg border border-ink-150 bg-white px-3 py-2.5 shadow-sm">
                  <span className="text-ink-600">{t.inspection.sections[k]}</span>
                  <span className={i === 2 ? "font-semibold text-warning" : "font-semibold text-success"}>
                    {i === 2 ? t.inspection.ratings.FAIR : t.inspection.ratings.GOOD}
                  </span>
                </div>
              ))}
            </div>
            <div className="p-7">
              <h2 className="flex items-center gap-2 text-[22px] font-bold text-ink-950">
                <ClipboardCheck className="size-6 text-ink-400" /> {t.landing.inspectionTitle}
              </h2>
              <p className="mt-3 leading-relaxed text-ink-600">{t.landing.inspectionText}</p>
            </div>
          </div>
        </Container>
      </section>

      {/* ───────── trust ───────── */}
      <section className="bg-ink-950 py-16 text-white sm:py-20">
        <Container>
          <h2 className="max-w-xl text-[28px] font-bold sm:text-[34px]">{t.landing.trustTitle}</h2>
          <div className="mt-10 grid gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10 sm:grid-cols-2 lg:grid-cols-4">
            {t.landing.trustPoints.map((p, i) => {
              const Icon = [Lock, Timer, History, Radar][i] ?? Gavel;
              return (
                <div key={p.title} className="bg-ink-950 p-6">
                  <Icon className="size-6 text-brand" aria-hidden />
                  <h3 className="mt-4 text-[16px] font-bold">{p.title}</h3>
                  <p className="mt-2 text-[14px] leading-relaxed text-ink-400">{p.text}</p>
                </div>
              );
            })}
          </div>
        </Container>
      </section>

      {/* ───────── CTA ───────── */}
      <section className="py-16 sm:py-20">
        <Container>
          <div className="relative isolate overflow-hidden rounded-2xl bg-brand px-8 py-12 sm:px-14">
            <FileSearch className="absolute -right-6 -bottom-8 -z-10 size-56 text-ink-950/5" aria-hidden />
            <h2 className="max-w-xl text-[28px] font-extrabold text-ink-950 sm:text-[34px]">{t.landing.ctaTitle}</h2>
            <p className="mt-3 max-w-xl text-ink-800">{t.landing.ctaText}</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <ButtonLink href="/register" size="lg">
                {t.nav.register} <ArrowRight className="size-4" />
              </ButtonLink>
              <ButtonLink href="/demo" variant="secondary" size="lg">
                {t.auth.tryDemo}
              </ButtonLink>
            </div>
          </div>
          <p className="mx-auto mt-8 max-w-3xl text-center text-[13px] text-ink-500">{t.landing.disclaimer}</p>
          <p className="sr-only">{fmt(t.market.subtitle, { count: counts.listings })}</p>
        </Container>
      </section>
      <CompareBar />
    </>
  );
}
