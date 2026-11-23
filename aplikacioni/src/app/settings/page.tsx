import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { Smartphone } from "lucide-react";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { requireUserPage } from "@/lib/auth/guards";
import { getI18n } from "@/lib/i18n";
import { changePasswordAction, signOutOthersAction, updateProfileAction } from "@/lib/actions/account";
import { setLocale } from "@/lib/actions/locale";
import { ActionButton, ActionForm, SubmitButton } from "@/components/client/forms";
import { Alert, Button, Card, CardHeader, Container, Field, Input, PageHeader } from "@/components/ui";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.settings.title };
}

export default async function SettingsPage() {
  const s = await requireUserPage("/settings");
  const { t, locale } = await getI18n();
  const [u] = await db.select().from(users).where(eq(users.id, s.user.id));
  return (
    <Container className="max-w-3xl py-8 sm:py-10">
      <PageHeader title={t.settings.title} />
      <div className="space-y-6">
        <Card>
          <CardHeader title={t.settings.profile} />
          <ActionForm action={updateProfileAction} className="grid gap-4 p-5 sm:grid-cols-2">
            <Field label={t.auth.fullName} name="fullName"><Input name="fullName" defaultValue={u.fullName} required /></Field>
            <Field label={t.auth.phone} name="phone"><Input name="phone" defaultValue={u.phone ?? ""} /></Field>
            <Field label={t.auth.email} name="email" className="sm:col-span-2"><Input name="email" defaultValue={u.email} disabled /></Field>
            <div className="sm:col-span-2"><SubmitButton pendingText={t.common.saving}>{t.common.save}</SubmitButton></div>
          </ActionForm>
        </Card>

        <Card>
          <CardHeader title={t.settings.language} />
          <div className="flex gap-2 p-5">
            {(["en", "de"] as const).map((l) => (
              <form key={l} action={setLocale}>
                <input type="hidden" name="locale" value={l} />
                <Button variant={locale === l ? "primary" : "secondary"} type="submit">{l === "en" ? t.common.english : t.common.german}</Button>
              </form>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader title={t.settings.changePassword} />
          {s.user.isDemo ? (
            <div className="p-5"><Alert tone="info">{t.settings.demoLocked}</Alert></div>
          ) : (
            <ActionForm action={changePasswordAction} resetOnSuccess className="grid gap-4 p-5 sm:grid-cols-2">
              <Field label={t.settings.currentPassword} name="currentPassword"><Input type="password" name="currentPassword" autoComplete="current-password" required /></Field>
              <Field label={t.settings.newPassword} name="newPassword" help={t.auth.passwordHelp}><Input type="password" name="newPassword" autoComplete="new-password" minLength={10} required /></Field>
              <div className="sm:col-span-2"><SubmitButton>{t.settings.changePassword}</SubmitButton></div>
            </ActionForm>
          )}
          <div className="border-t border-ink-100 p-5">
            <ActionButton action={signOutOthersAction} size="md">{t.settings.sessions}</ActionButton>
          </div>
        </Card>

        <Card className="p-5">
          <p className="flex items-center gap-2 font-semibold text-ink-950"><Smartphone className="size-4" />{t.settings.install}</p>
          <p className="mt-1 text-sm text-ink-600">{t.settings.installHelp}</p>
          <ul className="mt-3 space-y-1 text-[13.5px] text-ink-700">
            <li>• {t.help.installAndroid}</li>
            <li>• {t.help.installIos}</li>
            <li>• {t.help.installDesktop}</li>
          </ul>
        </Card>
      </div>
    </Container>
  );
}
