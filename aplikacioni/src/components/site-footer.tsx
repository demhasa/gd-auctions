import Link from "next/link";
import { getI18n } from "@/lib/i18n";
import { Logo } from "./brand";
import { Container } from "./ui";

export async function SiteFooter() {
  const { t } = await getI18n();
  const year = new Date().getFullYear();
  const cols = [
    {
      title: t.footer.marketplace,
      links: [
        { href: "/marketplace", label: t.nav.marketplace },
        { href: "/marketplace?saleType=AUCTION&sort=ending", label: t.nav.auctions },
        { href: "/compare", label: t.nav.compare },
        { href: "/register", label: t.nav.sell },
      ],
    },
    {
      title: t.footer.company,
      links: [
        { href: "/#how", label: t.nav.howItWorks },
        { href: "/help", label: t.nav.help },
        { href: "/demo", label: "Demo" },
      ],
    },
    {
      title: t.footer.legal,
      links: [
        { href: "/legal/imprint", label: t.legal.imprint },
        { href: "/legal/privacy", label: t.legal.privacy },
        { href: "/legal/terms", label: t.legal.terms },
        { href: "/legal/auction-rules", label: t.legal.auctionRules },
      ],
    },
  ];
  return (
    <footer className="mt-20 bg-ink-950 pb-24 text-ink-300 md:pb-0">
      <div className="hazard h-1.5 opacity-90" aria-hidden />
      <Container className="grid gap-10 py-14 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div>
          <Logo tone="light" />
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-ink-400">{t.footer.about}</p>
          <p className="mt-4 text-[13px] text-ink-500 italic">„{t.meta.taglineAlt}“</p>
        </div>
        {cols.map((c) => (
          <div key={c.title}>
            <p className="text-[12px] font-semibold tracking-[0.14em] text-white uppercase">{c.title}</p>
            <ul className="mt-4 space-y-2.5 text-sm">
              {c.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="text-ink-400 transition hover:text-brand">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </Container>
      <div className="border-t border-white/10">
        <Container className="flex flex-col gap-2 py-5 text-xs text-ink-500 sm:flex-row sm:items-center sm:justify-between">
          <span>© {year} GD Auctions. {t.footer.rights}</span>
          <span>{t.footer.project}</span>
        </Container>
      </div>
    </footer>
  );
}
