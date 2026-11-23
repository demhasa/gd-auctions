"use server";

import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { clientIp, createSession, destroySession, getSession } from "@/lib/auth/session";
import { getI18n } from "@/lib/i18n";
import { authenticate, registerCompany } from "@/lib/services/companies";
import { rateLimit } from "@/lib/services/rate-limit";
import { audit } from "@/lib/services/audit";
import { formObject, registerSchema, zodErrors } from "@/lib/validation";
import type { ActionState } from "./types";

/** Only allow relative in-app redirects (prevents open-redirect attacks). */
function safeNext(next: unknown, fallback: string): string {
  return typeof next === "string" && /^\/(?!\/)[\w\-/?=&%.]*$/.test(next) && !next.startsWith("/api/") ? next : fallback;
}

async function homeFor(userId: string): Promise<string> {
  const rows = await db.execute<{ platform_role: string; role: string | null }>(sql`
    select u.platform_role, c.role from users u
    left join company_members cm on cm.user_id = u.id left join companies c on c.id = cm.company_id
    where u.id = ${userId}`);
  const row = rows.rows[0];
  if (row?.platform_role === "ADMIN") return "/admin";
  return row?.role === "SELLER" ? "/seller" : "/buyer";
}

export async function login(_: ActionState, form: FormData): Promise<ActionState> {
  const { t } = await getI18n();
  const email = String(form.get("email") ?? "").slice(0, 160);
  const password = String(form.get("password") ?? "").slice(0, 200);
  if (!email || !password) return { ok: false, error: t.auth.invalidCredentials, at: Date.now() };
  const result = await authenticate(email, password, await clientIp());
  if (!result.ok) {
    const error =
      result.code === "RATE_LIMITED" ? t.auth.tooManyAttempts : result.code === "SUSPENDED" ? t.auth.suspended : t.auth.invalidCredentials;
    return { ok: false, error, at: Date.now() };
  }
  await createSession(result.userId);
  redirect(safeNext(form.get("next"), await homeFor(result.userId)));
}

export async function logout(): Promise<void> {
  const s = await getSession();
  if (s) await audit({ actorUserId: s.user.id, action: "auth.logout", entityType: "user", entityId: s.user.id });
  await destroySession();
  redirect("/");
}

const DEMO_EMAILS = {
  seller: "seller@demo.gd-auctions.de",
  buyer: "buyer@demo.gd-auctions.de",
  buyer2: "buyer2@demo.gd-auctions.de",
} as const;

/** One-click sign-in to the seeded demonstration accounts (never the administrator). */
export async function demoLogin(_: ActionState, form: FormData): Promise<ActionState> {
  const { t } = await getI18n();
  const role = String(form.get("role")) as keyof typeof DEMO_EMAILS;
  const email = DEMO_EMAILS[role];
  if (!email) return { ok: false, error: t.common.errorGeneric, at: Date.now() };
  const ip = await clientIp();
  const rl = await rateLimit(`demo-login:${ip ?? "unknown"}`, 30, 600);
  if (!rl.ok) return { ok: false, error: t.common.errorRateLimited, at: Date.now() };
  const [user] = await db
    .select({ id: users.id, isDemo: users.isDemo, status: users.status })
    .from(users)
    .where(sql`lower(${users.email}) = ${email}`);
  if (!user || !user.isDemo || user.status !== "ACTIVE") return { ok: false, error: t.auth.demoUnavailable, at: Date.now() };
  await destroySession();
  await createSession(user.id);
  await audit({ actorUserId: user.id, action: "auth.demo_login", entityType: "user", entityId: user.id, ip });
  redirect(role === "seller" ? "/seller" : "/buyer");
}

export async function register(_: ActionState, form: FormData): Promise<ActionState> {
  const { t } = await getI18n();
  const parsed = registerSchema.safeParse(formObject(form));
  if (!parsed.success) {
    const fieldErrors = zodErrors(parsed.error);
    const messages: Record<string, string> = {};
    for (const key of Object.keys(fieldErrors)) {
      messages[key] =
        key === "password" ? t.auth.passwordHelp : key === "acceptTerms" ? t.auth.acceptTerms : key === "vatId" ? t.auth.vatHelp : t.common.errorValidation;
    }
    return { ok: false, error: t.common.errorValidation, fieldErrors: messages, at: Date.now() };
  }
  const d = parsed.data;
  const result = await registerCompany(
    {
      role: d.role,
      fullName: d.fullName,
      email: d.email,
      password: d.password,
      phone: d.phone,
      legalName: d.legalName,
      street: d.street,
      postalCode: d.postalCode,
      city: d.city,
      country: d.country,
      vatId: d.vatId,
      registerCourt: d.registerCourt,
      registerNumber: d.registerNumber,
      website: d.website,
      businessEmail: d.businessEmail,
      contactPerson: d.contactPerson,
    },
    await clientIp(),
  );
  if (!result.ok) {
    return {
      ok: false,
      error: result.code === "EMAIL_TAKEN" ? t.auth.emailTaken : t.common.errorRateLimited,
      fieldErrors: result.code === "EMAIL_TAKEN" ? { email: t.auth.emailTaken } : undefined,
      at: Date.now(),
    };
  }
  await createSession(result.userId);
  redirect("/verification?welcome=1");
}
