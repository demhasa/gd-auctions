import type { Metadata } from "next";
import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { Bell, BellRing } from "lucide-react";
import { db } from "@/lib/db";
import { notificationPreferences, notifications, NOTIFICATION_TYPES } from "@/lib/db/schema";
import { requireUserPage } from "@/lib/auth/guards";
import { getI18n } from "@/lib/i18n";
import { fmt } from "@/lib/i18n/format";
import { renderNotification } from "@/lib/services/notifications";
import { formatDateTime } from "@/lib/time";
import { markAllReadAction, savePreferencesAction } from "@/lib/actions/account";
import { ActionButton, ActionForm, SubmitButton } from "@/components/client/forms";
import { Card, CardHeader, Container, EmptyState, PageHeader, cn } from "@/components/ui";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.notifications.title };
}

export default async function NotificationsPage() {
  const s = await requireUserPage("/notifications");
  const { t, locale } = await getI18n();
  const [list, prefs] = await Promise.all([
    db.select().from(notifications).where(eq(notifications.userId, s.user.id)).orderBy(desc(notifications.createdAt)).limit(100),
    db.select().from(notificationPreferences).where(eq(notificationPreferences.userId, s.user.id)),
  ]);
  const prefMap = new Map(prefs.map((p) => [p.type, p]));
  const unread = list.filter((n) => !n.readAt).length;
  return (
    <Container className="max-w-5xl py-8 sm:py-10">
      <PageHeader
        title={t.notifications.title}
        subtitle={fmt(t.notifications.unread, { count: unread })}
        actions={unread > 0 && <ActionButton action={markAllReadAction} size="md">{t.notifications.markAllRead}</ActionButton>}
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="overflow-hidden">
          {list.length === 0 ? (
            <EmptyState icon={Bell} title={t.notifications.empty} className="m-4 border-0" />
          ) : (
            <ul className="divide-y divide-ink-100">
              {list.map((n) => {
                const r = renderNotification(n.type, n.params, locale);
                return (
                  <li key={n.id}>
                    <Link href={n.link ?? "#"} className={cn("flex gap-3 px-5 py-4 transition hover:bg-ink-50", !n.readAt && "bg-brand-50/60")}>
                      <span className={cn("mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg", n.readAt ? "bg-ink-100 text-ink-400" : "bg-brand text-ink-950")}>
                        {n.readAt ? <Bell className="size-4" /> : <BellRing className="size-4" />}
                      </span>
                      <div className="min-w-0">
                        <p className={cn("text-[14.5px]", n.readAt ? "text-ink-800" : "font-semibold text-ink-950")}>{r.title}</p>
                        <p className="text-[13.5px] text-ink-600">{r.body}</p>
                        <p className="mt-1 text-[12px] text-ink-400">{formatDateTime(n.createdAt, locale)}</p>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <Card className="self-start">
          <CardHeader title={t.notifications.preferences} />
          <ActionForm action={savePreferencesAction} className="p-5">
            <div className="mb-2 grid grid-cols-[1fr_48px_48px] gap-2 text-[11.5px] font-semibold tracking-wide text-ink-500 uppercase">
              <span />
              <span className="text-center">{t.notifications.inApp}</span>
              <span className="text-center">{t.notifications.email}</span>
            </div>
            <div className="divide-y divide-ink-100">
              {NOTIFICATION_TYPES.map((type) => {
                const p = prefMap.get(type);
                const title = (t.notifications.types as Record<string, { title: string }>)[type]?.title.replace(/[„"]?\{\w+\}[“"]?/g, "…") ?? type;
                return (
                  <div key={type} className="grid grid-cols-[1fr_48px_48px] items-center gap-2 py-2 text-[13px] text-ink-700">
                    <span>{title}</span>
                    <input type="checkbox" name={`inApp:${type}`} defaultChecked={p?.inApp ?? true} className="mx-auto size-4 accent-ink-950" aria-label={`${title} ${t.notifications.inApp}`} />
                    <input type="checkbox" name={`email:${type}`} defaultChecked={p?.email ?? true} className="mx-auto size-4 accent-ink-950" aria-label={`${title} ${t.notifications.email}`} />
                  </div>
                );
              })}
            </div>
            <SubmitButton className="mt-4 w-full" pendingText={t.common.saving}>{t.common.save}</SubmitButton>
          </ActionForm>
        </Card>
      </div>
    </Container>
  );
}
