import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, LogOut } from "lucide-react";
import { requireUserPage } from "@/lib/auth/guards";
import { getI18n } from "@/lib/i18n";
import { logout } from "@/lib/actions/auth";
import { setLocale } from "@/lib/actions/locale";
import { accountLinks } from "@/components/site-header";
import { Badge, Card, CompanyAvatar, Container } from "@/components/ui";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.nav.account };
}

/** Mobile account hub (bottom-navigation "Account" tab). */
export default async function AccountPage() {
  const s = await requireUserPage("/account");
  const { t, locale } = await getI18n();
  const links = accountLinks(s, t);
  return (
    <Container className="max-w-xl py-6">
      <Card className="flex items-center gap-3 p-4">
        <CompanyAvatar name={s.company?.legalName ?? s.user.fullName} logoUrl={s.company?.logoUrl} size={48} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-ink-950">{s.company?.legalName ?? s.user.fullName}</p>
          <p className="truncate text-[13px] text-ink-500">{s.user.fullName} · {s.user.email}</p>
          <div className="mt-1.5 flex gap-1.5">
            {s.company && <Badge tone={s.company.verificationStatus === "VERIFIED" ? "success" : "warning"}>{t.status.verification[s.company.verificationStatus as keyof typeof t.status.verification]}</Badge>}
            {s.user.isDemo && <Badge tone="brand">{t.common.demoAccount}</Badge>}
          </div>
        </div>
      </Card>
      <Card className="mt-4 divide-y divide-ink-100 overflow-hidden">
        {links.map((l) => (
          <Link key={l.href} href={l.href} className="flex items-center justify-between px-4 py-3.5 text-[15px] text-ink-800 active:bg-ink-50">
            {l.label}
            <ChevronRight className="size-4 text-ink-300" />
          </Link>
        ))}
      </Card>
      <Card className="mt-4 flex items-center justify-between p-4">
        <span className="text-[15px] text-ink-800">{t.common.language}</span>
        <form action={setLocale}>
          <input type="hidden" name="locale" value={locale === "en" ? "de" : "en"} />
          <button type="submit" className="rounded-md border border-ink-200 px-3 py-1.5 text-sm font-semibold">{locale === "en" ? "EN → DE" : "DE → EN"}</button>
        </form>
      </Card>
      <form action={logout} className="mt-4">
        <button type="submit" className="flex w-full items-center justify-center gap-2 rounded-xl border border-ink-200 bg-white px-4 py-3.5 text-[15px] font-medium text-danger">
          <LogOut className="size-4" /> {t.nav.logout}
        </button>
      </form>
    </Container>
  );
}
