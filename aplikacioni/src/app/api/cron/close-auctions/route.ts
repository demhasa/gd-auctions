import { timingSafeEqual } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { closeExpiredAuctions, sendEndingSoonReminders } from "@/lib/auctions/engine";
import { flushEmailOutbox } from "@/lib/services/email";
import { json } from "@/lib/http";

export const maxDuration = 60;

function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const header = req.headers.get("authorization") ?? "";
  if (!secret || secret.length < 16) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(header);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Scheduled maintenance: closes expired auctions, sends "ending soon" reminders, delivers queued
 * e-mails and removes expired sessions / stale rate-limit windows. Idempotent and safe to run often.
 * Called by Vercel Cron and a GitHub Actions schedule with `Authorization: Bearer $CRON_SECRET`.
 */
export async function GET(req: Request) {
  if (!authorized(req)) return json({ error: "UNAUTHORIZED" }, 401);
  const started = Date.now();
  const closed = await closeExpiredAuctions(200);
  const reminders = await sendEndingSoonReminders();
  const email = await flushEmailOutbox(100);
  await db.execute(sql`delete from sessions where expires_at < now()`);
  await db.execute(sql`delete from rate_limits where window_start < now() - interval '1 day'`);
  return json({ ok: true, closed, reminders, email, ms: Date.now() - started });
}
