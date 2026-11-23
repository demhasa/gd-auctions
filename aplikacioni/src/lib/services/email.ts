import "server-only";
import { eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { emailOutbox } from "@/lib/db/schema";

/**
 * Delivers queued e-mails. With RESEND_API_KEY set, mails are sent through Resend's
 * HTTP API; without it they are marked SKIPPED, so nothing pretends to have been sent.
 */
export async function flushEmailOutbox(limit = 25): Promise<{ sent: number; skipped: number; failed: number }> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM ?? "GD Auctions <onboarding@resend.dev>";
  // Claim a batch atomically so parallel workers never send the same mail twice.
  const claimed = await db.execute<{ id: string; to_email: string; subject: string; body_text: string }>(sql`
    update email_outbox set status = 'FAILED', error = 'IN_PROGRESS'
    where id in (
      select id from email_outbox where status = 'PENDING' order by created_at limit ${limit} for update skip locked
    )
    returning id, to_email, subject, body_text`);
  let sent = 0;
  let skipped = 0;
  let failed = 0;
  for (const mail of claimed.rows) {
    if (!key) {
      await db.update(emailOutbox).set({ status: "SKIPPED", error: "NO_PROVIDER_CONFIGURED" }).where(eq(emailOutbox.id, mail.id));
      skipped++;
      continue;
    }
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to: [mail.to_email], subject: mail.subject, text: mail.body_text }),
      });
      const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
      if (!res.ok) throw new Error(body.message ?? `HTTP ${res.status}`);
      await db
        .update(emailOutbox)
        .set({ status: "SENT", providerId: body.id ?? null, error: null, sentAt: new Date() })
        .where(eq(emailOutbox.id, mail.id));
      sent++;
    } catch (error) {
      await db
        .update(emailOutbox)
        .set({ status: "FAILED", error: error instanceof Error ? error.message.slice(0, 300) : "UNKNOWN" })
        .where(eq(emailOutbox.id, mail.id));
      failed++;
    }
  }
  return { sent, skipped, failed };
}

export async function emailStats() {
  return db
    .select({ status: emailOutbox.status, n: sql<number>`count(*)::int` })
    .from(emailOutbox)
    .groupBy(emailOutbox.status);
}
