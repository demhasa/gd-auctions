import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { getI18n } from "@/lib/i18n";
import { login } from "@/lib/actions/auth";
import { AuthShell } from "@/components/auth-shell";
import { ActionForm, SubmitButton } from "@/components/client/forms";
import { ButtonLink, Field, Input } from "@/components/ui";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.nav.login };
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const [{ t }, session] = await Promise.all([getI18n(), getSession()]);
  if (session) redirect(session.user.platformRole === "ADMIN" ? "/admin" : session.company?.role === "SELLER" ? "/seller" : "/buyer");
  return (
    <AuthShell quote={t.meta.tagline}>
      <h1 className="text-[28px] font-extrabold text-ink-950">{t.auth.loginTitle}</h1>
      <p className="mt-2 text-ink-500">{t.auth.loginSubtitle}</p>
      <ActionForm action={login} className="mt-8 space-y-4">
        <input type="hidden" name="next" value={next ?? ""} />
        <Field label={t.auth.email} name="email">
          <Input name="email" type="email" autoComplete="username" required />
        </Field>
        <Field label={t.auth.password} name="password">
          <Input name="password" type="password" autoComplete="current-password" required />
        </Field>
        <SubmitButton size="lg" className="w-full" pendingText={t.auth.loggingIn}>
          {t.auth.loginButton}
        </SubmitButton>
      </ActionForm>
      <div className="mt-8 space-y-4 border-t border-ink-150 pt-6 text-sm text-ink-600">
        <p>
          {t.auth.noAccount}{" "}
          <Link href="/register" className="link">
            {t.auth.registerLink}
          </Link>
        </p>
        <ButtonLink href="/demo" variant="secondary" className="w-full">
          {t.auth.tryDemo}
        </ButtonLink>
      </div>
    </AuthShell>
  );
}
