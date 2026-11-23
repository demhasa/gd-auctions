import "server-only";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { db, type DbOrTx } from "@/lib/db";
import {
  companyMembers,
  emailOutbox,
  notificationPreferences,
  notifications,
  users,
  type NotificationType,
} from "@/lib/db/schema";
import { getDictionary } from "@/lib/i18n";
import { fmt } from "@/lib/i18n/format";
import { formatCents } from "@/lib/money";
import { formatDateTime } from "@/lib/time";

export type NotifyInput = {
  type: NotificationType;
  params: Record<string, string | number>;
  link?: string;
  /** Stable key per event; the same user never receives the same event twice. */
  dedupeKey: string;
};

export function renderNotification(type: string, params: Record<string, string | number>, locale: "en" | "de") {
  const t = getDictionary(locale);
  const tpl = (t.notifications.types as Record<string, { title: string; body: string }>)[type];
  if (!tpl) return { title: type, body: "" };
  // Localise outcome codes inside params.
  const p = { ...params };
  if (typeof p.outcome === "string" && p.outcome in t.status.outcome) {
    p.outcome = t.status.outcome[p.outcome as keyof typeof t.status.outcome];
  }
  if (typeof p.amountCents === "number") p.amount = formatCents(p.amountCents, locale);
  if (typeof p.endsAt === "string") p.endsAt = formatDateTime(p.endsAt, locale);
  return { title: fmt(tpl.title, p), body: fmt(tpl.body, p) };
}

/** Notify specific users. Respects preferences, deduplicates, queues e-mail in the same transaction. */
export async function notifyUsers(userIds: string[], input: NotifyInput, tx: DbOrTx = db): Promise<void> {
  const unique = [...new Set(userIds)].filter(Boolean);
  if (unique.length === 0) return;

  const prefs = await tx
    .select()
    .from(notificationPreferences)
    .where(and(inArray(notificationPreferences.userId, unique), eq(notificationPreferences.type, input.type)));
  const prefByUser = new Map(prefs.map((p) => [p.userId, p]));
  const recipients = await tx
    .select({ id: users.id, email: users.email, locale: users.locale, status: users.status })
    .from(users)
    .where(inArray(users.id, unique));

  for (const user of recipients) {
    if (user.status !== "ACTIVE") continue;
    const pref = prefByUser.get(user.id);
    const inApp = pref?.inApp ?? true;
    const email = pref?.email ?? true;
    if (!inApp && !email) continue;

    const inserted = await tx
      .insert(notifications)
      .values({
        userId: user.id,
        type: input.type,
        params: input.params,
        link: input.link ?? null,
        dedupeKey: input.dedupeKey,
        // When in-app is disabled we still keep the row (for de-duplication) but mark it read.
        readAt: inApp ? null : new Date(),
      })
      .onConflictDoNothing({ target: [notifications.userId, notifications.dedupeKey] })
      .returning({ id: notifications.id });

    if (inserted.length === 0 || !email) continue; // duplicate event or e-mail disabled
    const { title, body } = renderNotification(input.type, input.params, user.locale === "de" ? "de" : "en");
    const appUrl = process.env.APP_URL ?? "https://gd-auctions.vercel.app";
    await tx.insert(emailOutbox).values({
      notificationId: inserted[0].id,
      toEmail: user.email,
      subject: `GD Auctions · ${title}`,
      bodyText: `${title}\n\n${body}\n\n${input.link ? appUrl + input.link : appUrl}\n\n— GD Auctions`,
    });
  }
}

/** Notify every member of a company. */
export async function notifyCompany(companyId: string | null | undefined, input: NotifyInput, tx: DbOrTx = db) {
  if (!companyId) return;
  const members = await tx
    .select({ userId: companyMembers.userId })
    .from(companyMembers)
    .where(eq(companyMembers.companyId, companyId));
  await notifyUsers(
    members.map((m) => m.userId),
    input,
    tx,
  );
}

export async function unreadCount(userId: string): Promise<number> {
  const rows = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
  return rows[0]?.n ?? 0;
}
