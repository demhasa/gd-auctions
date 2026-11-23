import type { Metadata } from "next";
import Image from "next/image";
import { ArrowRight, Building2, Gavel, Info, Users } from "lucide-react";
import { getI18n } from "@/lib/i18n";
import { demoLogin } from "@/lib/actions/auth";
import { ActionForm, SubmitButton } from "@/components/client/forms";
import { GdSymbol } from "@/components/brand";
import { Container } from "@/components/ui";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.auth.demoTitle };
}

export default async function DemoPage() {
  const { t } = await getI18n();
  return (
    <div className="relative isolate overflow-hidden bg-ink-950 py-14 text-white sm:py-20">
      <Image src="/images/machines/hero-site-2.jpg" alt="" fill sizes="100vw" className="-z-10 object-cover opacity-25" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-b from-ink-950/60 via-ink-950/90 to-ink-950" />
      <Container className="max-w-5xl">
        <div className="mx-auto max-w-2xl text-center">
          <span className="hazard mx-auto block h-1.5 w-24 rounded-full" />
          <h1 className="mt-6 text-[32px] font-extrabold sm:text-[42px]">{t.auth.demoTitle}</h1>
          <p className="mt-4 text-[16px] leading-relaxed text-ink-300">{t.auth.demoSubtitle}</p>
          <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-brand/40 bg-brand/10 px-3 py-1 text-[12.5px] font-semibold text-brand">
            <Info className="size-3.5" /> {t.auth.demoNotice}
          </p>
        </div>

        <div className="mt-12 grid gap-5 md:grid-cols-2">
          {/* seller */}
          <div className="flex flex-col rounded-2xl border border-white/10 bg-white p-7 text-ink-950 shadow-[var(--shadow-lift)]">
            <div className="flex items-center gap-3">
              <span className="grid size-12 place-items-center rounded-xl bg-ink-950 text-brand">
                <Building2 className="size-6" />
              </span>
              <div>
                <p className="eyebrow">{t.common.demoAccount}</p>
                <p className="font-display text-[18px] font-bold">{t.auth.demoSellerCompany}</p>
              </div>
            </div>
            <p className="mt-4 flex-1 text-[15px] text-ink-600">{t.auth.demoSellerText}</p>
            <ActionForm action={demoLogin} className="mt-6">
              <input type="hidden" name="role" value="seller" />
              <SubmitButton size="lg" className="w-full">
                {t.auth.demoSeller} <ArrowRight className="size-4" />
              </SubmitButton>
            </ActionForm>
          </div>
          {/* buyer: G&D */}
          <div className="flex flex-col rounded-2xl border-2 border-brand bg-white p-7 text-ink-950 shadow-[var(--shadow-lift)]">
            <div className="flex items-center gap-3">
              <span className="grid size-12 place-items-center rounded-xl bg-brand">
                <GdSymbol className="h-6 w-auto text-ink-950" />
              </span>
              <div>
                <p className="eyebrow">{t.common.demoAccount}</p>
                <p className="font-display text-[18px] leading-tight font-bold">{t.auth.demoBuyerCompany}</p>
              </div>
            </div>
            <p className="mt-4 flex-1 text-[15px] text-ink-600">{t.auth.demoBuyerText}</p>
            <ActionForm action={demoLogin} className="mt-6">
              <input type="hidden" name="role" value="buyer" />
              <SubmitButton size="lg" variant="brand" className="w-full">
                {t.auth.demoBuyer} <Gavel className="size-4" />
              </SubmitButton>
            </ActionForm>
          </div>
        </div>

        <div className="mx-auto mt-6 flex max-w-2xl flex-col items-center gap-3 rounded-xl border border-white/10 bg-white/5 p-5 text-center sm:flex-row sm:text-left">
          <Users className="size-6 shrink-0 text-brand" />
          <div className="flex-1">
            <p className="text-sm font-semibold">{t.auth.demoBuyer2}</p>
            <p className="text-[13px] text-ink-400">{t.auth.demoBuyer2Company}</p>
          </div>
          <ActionForm action={demoLogin}>
            <input type="hidden" name="role" value="buyer2" />
            <SubmitButton variant="secondary">{t.auth.demoBuyer}</SubmitButton>
          </ActionForm>
        </div>
      </Container>
    </div>
  );
}
