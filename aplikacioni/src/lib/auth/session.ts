import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { and, eq, gt } from "drizzle-orm";
import { db } from "@/lib/db";
import { companies, companyMembers, sessions, users } from "@/lib/db/schema";

export const SESSION_COOKIE = "gda_session";
const SESSION_DAYS = 7;

export type SessionUser = {
  id: string;
  email: string;
  fullName: string;
  locale: "en" | "de";
  platformRole: "USER" | "ADMIN";
  isDemo: boolean;
};

export type SessionCompany = {
  id: string;
  slug: string;
  legalName: string;
  role: "SELLER" | "BUYER";
  verificationStatus: string;
  memberRole: string;
  isDemo: boolean;
  logoUrl: string | null;
};

export type Session = { sessionId: string; user: SessionUser; company: SessionCompany | null };

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function clientIp(): Promise<string | null> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
}

export async function createSession(userId: string): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const h = await headers();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.insert(sessions).values({
    id: hashToken(token),
    userId,
    expiresAt,
    ip: await clientIp(),
    userAgent: h.get("user-agent")?.slice(0, 300) ?? null,
  });
  await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, userId));
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.delete(sessions).where(eq(sessions.id, hashToken(token)));
  jar.delete(SESSION_COOKIE);
}

/** Reads and validates the session once per request (React cache). */
export const getSession = cache(async (): Promise<Session | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const rows = await db
    .select({
      sessionId: sessions.id,
      user: {
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        locale: users.locale,
        platformRole: users.platformRole,
        isDemo: users.isDemo,
        status: users.status,
      },
      company: {
        id: companies.id,
        slug: companies.slug,
        legalName: companies.legalName,
        role: companies.role,
        verificationStatus: companies.verificationStatus,
        isDemo: companies.isDemo,
        logoUrl: companies.logoUrl,
      },
      memberRole: companyMembers.memberRole,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .leftJoin(companyMembers, eq(companyMembers.userId, users.id))
    .leftJoin(companies, eq(companies.id, companyMembers.companyId))
    .where(and(eq(sessions.id, hashToken(token)), gt(sessions.expiresAt, new Date())))
    .limit(1);
  const row = rows[0];
  if (!row || row.user.status !== "ACTIVE") return null;
  const { status: _status, ...user } = row.user;
  void _status;
  return {
    sessionId: row.sessionId,
    user: user as SessionUser,
    company:
      row.company && row.company.id
        ? ({ ...row.company, memberRole: row.memberRole ?? "MEMBER" } as SessionCompany)
        : null,
  };
});
