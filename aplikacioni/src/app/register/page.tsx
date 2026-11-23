import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { getI18n } from "@/lib/i18n";
import { register } from "@/lib/actions/auth";
import { COUNTRY_CODES } from "@/lib/validation";
import { AuthShell } from "@/components/auth-shell";
import { RegisterForm } from "./register-form";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.auth.registerTitle };
}

export default async function RegisterPage() {
  const [{ t }, session] = await Promise.all([getI18n(), getSession()]);
  if (session) redirect("/");
  return (
    <AuthShell quote={t.landing.verificationTitle} wide>
      <h1 className="text-[28px] font-extrabold text-ink-950">{t.auth.registerTitle}</h1>
      <p className="mt-2 text-ink-500">{t.auth.registerSubtitle}</p>
      <RegisterForm action={register} countries={[...COUNTRY_CODES]} />
      <p className="mt-6 text-sm text-ink-600">
        {t.auth.haveAccount}{" "}
        <Link href="/login" className="link">
          {t.nav.login}
        </Link>
      </p>
    </AuthShell>
  );
}
