import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getI18n } from "@/lib/i18n";
import { getSettings } from "@/lib/services/settings";
import { Alert, Container, cn } from "@/components/ui";
import { legalContent, LEGAL_DOCS, type LegalDoc } from "./content";

type Props = { params: Promise<{ doc: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { doc } = await params;
  const { t } = await getI18n();
  const titles: Record<LegalDoc, string> = { imprint: t.legal.imprint, privacy: t.legal.privacy, terms: t.legal.terms, "auction-rules": t.legal.auctionRules };
  return { title: titles[doc as LegalDoc] ?? "Legal" };
}

export default async function LegalPage({ params }: Props) {
  const { doc } = await params;
  if (!(LEGAL_DOCS as readonly string[]).includes(doc)) notFound();
  const { t, locale } = await getI18n();
  const settings = await getSettings();
  const content = legalContent(doc as LegalDoc, locale, settings);
  const titles: Record<LegalDoc, string> = { imprint: t.legal.imprint, privacy: t.legal.privacy, terms: t.legal.terms, "auction-rules": t.legal.auctionRules };
  return (
    <Container className="max-w-3xl py-10 sm:py-14">
      <nav className="mb-6 flex flex-wrap gap-2">
        {LEGAL_DOCS.map((d) => (
          <Link key={d} href={`/legal/${d}`} className={cn("rounded-full border px-3 py-1 text-[13px] font-medium", d === doc ? "border-ink-950 bg-ink-950 text-white" : "border-ink-200 bg-white text-ink-700 hover:border-ink-400")}>
            {titles[d]}
          </Link>
        ))}
      </nav>
      <h1 className="text-[30px] font-extrabold text-ink-950">{titles[doc as LegalDoc]}</h1>
      <Alert tone="warning" className="my-6">{t.legal.draftNotice}</Alert>
      <article className="space-y-6">
        {content.map((section) => (
          <section key={section.h}>
            <h2 className="text-[18px] font-bold text-ink-950">{section.h}</h2>
            {section.p.map((p, i) => (
              <p key={i} className="mt-2 text-[15px] leading-relaxed whitespace-pre-line text-ink-700">{p}</p>
            ))}
          </section>
        ))}
      </article>
    </Container>
  );
}
