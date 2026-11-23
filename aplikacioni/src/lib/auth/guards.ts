import "server-only";
import { redirect } from "next/navigation";
import { getSession, type Session, type SessionCompany } from "./session";

/**
 * Authorization helpers. Every server action, route handler and protected page calls one of
 * these — the URL or a hidden form field never decides what a user may do.
 */
export class AuthError extends Error {
  constructor(
    public code: "UNAUTHENTICATED" | "FORBIDDEN" | "NOT_VERIFIED" | "NO_COMPANY",
    message?: string,
  ) {
    super(message ?? code);
  }
}

export type CompanySession = Session & { company: SessionCompany };

/* Page guards: redirect. */

export async function requireUserPage(next = "/"): Promise<Session> {
  const s = await getSession();
  if (!s) redirect(`/login?next=${encodeURIComponent(next)}`);
  return s;
}

export async function requireCompanyPage(role?: "SELLER" | "BUYER", next = "/"): Promise<CompanySession> {
  const s = await requireUserPage(next);
  if (s.user.platformRole === "ADMIN") redirect("/admin");
  if (!s.company) redirect("/register");
  if (role && s.company.role !== role) redirect(s.company.role === "SELLER" ? "/seller" : "/buyer");
  return s as CompanySession;
}

export async function requireAdminPage(): Promise<Session> {
  const s = await requireUserPage("/admin");
  if (s.user.platformRole !== "ADMIN") redirect("/");
  return s;
}

/* Action / API guards: throw AuthError. */

export async function requireUser(): Promise<Session> {
  const s = await getSession();
  if (!s) throw new AuthError("UNAUTHENTICATED");
  return s;
}

export async function requireCompany(role?: "SELLER" | "BUYER"): Promise<CompanySession> {
  const s = await requireUser();
  if (!s.company) throw new AuthError("NO_COMPANY");
  if (role && s.company.role !== role) throw new AuthError("FORBIDDEN");
  return s as CompanySession;
}

export async function requireVerifiedCompany(role?: "SELLER" | "BUYER"): Promise<CompanySession> {
  const s = await requireCompany(role);
  if (s.company.verificationStatus !== "VERIFIED") throw new AuthError("NOT_VERIFIED");
  return s;
}

export async function requireAdmin(): Promise<Session> {
  const s = await requireUser();
  if (s.user.platformRole !== "ADMIN") throw new AuthError("FORBIDDEN");
  return s;
}

export function isVerified(s: Session | null): boolean {
  return s?.company?.verificationStatus === "VERIFIED";
}
