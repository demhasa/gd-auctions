import type { Metadata } from "next";
import Link from "next/link";
import { ChevronDown, Smartphone } from "lucide-react";
import { getI18n } from "@/lib/i18n";
import { Card, Container, PageHeader } from "@/components/ui";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.help.title };
}

export default async function HelpPage() {
  const { t } = await getI18n();
  return (
    <Container className="max-w-4xl py-10 sm:py-14">
      <PageHeader title={t.help.title} subtitle={t.help.subtitle} />
      <div className="space-y-3">
        {t.help.faq.map((item, i) => (
          <details key={item.q} className="group card overflow-hidden" open={i === 0}>
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 font-semibold text-ink-950 [&::-webkit-details-marker]:hidden">
              {item.q}
              <ChevronDown className="size-5 shrink-0 text-ink-400 transition group-open:rotate-180" />
            </summary>
            <p className="px-5 pb-5 text-[15px] leading-relaxed text-ink-600">{item.a}</p>
          </details>
        ))}
      </div>
      <Card id="install" className="mt-10 scroll-mt-24 p-6">
        <h2 className="flex items-center gap-2 text-[20px] font-bold text-ink-950"><Smartphone className="size-5" />{t.help.installTitle}</h2>
        <ul className="mt-4 space-y-2 text-[15px] text-ink-700">
          <li>• {t.help.installAndroid}</li>
          <li>• {t.help.installIos}</li>
          <li>• {t.help.installDesktop}</li>
        </ul>
      </Card>
      <p className="mt-10 text-sm text-ink-500">
        {t.help.contact}{" "}
        <Link href="/legal/imprint" className="link">{t.legal.imprint}</Link>
      </p>
    </Container>
  );
}
