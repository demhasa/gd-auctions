import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  companies,
  companyMembers,
  companyVerificationDocuments,
  companyVerifications,
  sessions,
  users,
} from "@/lib/db/schema";
import { DUMMY_HASH, hashPassword, verifyPassword } from "@/lib/auth/password";
import { audit } from "./audit";
import { checkDuplicateCompany, checkLoginFailures } from "./fraud";
import { notifyCompany } from "./notifications";
import { rateLimit } from "./rate-limit";
import { checkVies } from "./vies";

export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/&/g, "und")
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_-]+/g, "-")
    .slice(0, 60);
}

export type RegisterInput = {
  role: "SELLER" | "BUYER";
  fullName: string;
  email: string;
  password: string;
  phone: string | null;
  legalName: string;
  street: string;
  postalCode: string;
  city: string;
  country: string;
  vatId: string | null;
  registerCourt: string | null;
  registerNumber: string | null;
  website: string | null;
  businessEmail: string;
  contactPerson: string;
};

export async function registerCompany(
  input: RegisterInput,
  ip: string | null,
): Promise<{ ok: true; userId: string; companyId: string } | { ok: false; code: "EMAIL_TAKEN" | "RATE_LIMITED" }> {
  const rl = await rateLimit(`register:${ip ?? "unknown"}`, 5, 3600);
  if (!rl.ok) return { ok: false, code: "RATE_LIMITED" };
  const email = input.email.trim().toLowerCase();
  const exists = await db.select({ id: users.id }).from(users).where(sql`lower(${users.email}) = ${email}`);
  if (exists.length) return { ok: false, code: "EMAIL_TAKEN" };
  const passwordHash = await hashPassword(input.password);
  const base = slugify(input.legalName) || "company";
  const result = await db.transaction(async (tx) => {
    const [user] = await tx
      .insert(users)
      .values({ email, passwordHash, fullName: input.fullName, phone: input.phone })
      .returning({ id: users.id });
    const taken = await tx.select({ slug: companies.slug }).from(companies).where(sql`${companies.slug} like ${base + "%"}`);
    const slug = taken.some((t) => t.slug === base) ? `${base}-${taken.length + 1}` : base;
    const [company] = await tx
      .insert(companies)
      .values({
        slug,
        legalName: input.legalName,
        role: input.role,
        street: input.street,
        postalCode: input.postalCode,
        city: input.city,
        country: input.country,
        vatId: input.vatId,
        registerCourt: input.registerCourt,
        registerNumber: input.registerNumber,
        website: input.website,
        businessEmail: input.businessEmail,
        phone: input.phone,
        contactPerson: input.contactPerson,
      })
      .returning({ id: companies.id });
    await tx.insert(companyMembers).values({ companyId: company.id, userId: user.id, memberRole: "OWNER" });
    await audit(
      { actorUserId: user.id, actorCompanyId: company.id, action: "company.registered", entityType: "company", entityId: company.id, ip },
      tx,
    );
    return { userId: user.id, companyId: company.id };
  });
  await checkDuplicateCompany(result.companyId, input.vatId, input.legalName, input.postalCode);
  return { ok: true, ...result };
}

export async function authenticate(
  emailRaw: string,
  password: string,
  ip: string | null,
): Promise<{ ok: true; userId: string } | { ok: false; code: "INVALID" | "SUSPENDED" | "RATE_LIMITED" }> {
  const email = emailRaw.trim().toLowerCase();
  const byIp = await rateLimit(`login-ip:${ip ?? "unknown"}`, 30, 900);
  const byEmail = await rateLimit(`login:${email}`, 10, 900);
  if (!byIp.ok || !byEmail.ok) {
    await checkLoginFailures(email, byEmail.count);
    return { ok: false, code: "RATE_LIMITED" };
  }
  const [user] = await db.select().from(users).where(sql`lower(${users.email}) = ${email}`);
  const valid = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !valid) {
    await checkLoginFailures(email, byEmail.count);
    return { ok: false, code: "INVALID" };
  }
  if (user.status !== "ACTIVE") return { ok: false, code: "SUSPENDED" };
  await audit({ actorUserId: user.id, action: "auth.login", entityType: "user", entityId: user.id, ip });
  return { ok: true, userId: user.id };
}

export async function changePassword(userId: string, current: string, next: string, keepSessionId: string) {
  const [user] = await db.select().from(users).where(eq(users.id, userId));
  if (!user || user.isDemo) return { ok: false as const, code: "DEMO" as const };
  if (!(await verifyPassword(current, user.passwordHash))) return { ok: false as const, code: "WRONG" as const };
  await db.update(users).set({ passwordHash: await hashPassword(next) }).where(eq(users.id, userId));
  await db.delete(sessions).where(and(eq(sessions.userId, userId), sql`${sessions.id} <> ${keepSessionId}`));
  await audit({ actorUserId: userId, action: "auth.password_changed", entityType: "user", entityId: userId });
  return { ok: true as const };
}

/** Starts a review: snapshots the submitted data, runs the advisory VIES check, sets PENDING_REVIEW. */
export async function submitVerification(
  companyId: string,
  userId: string,
  note: string | null,
  documents: { fileId: string; docType: string }[],
  ip: string | null,
): Promise<{ ok: true } | { ok: false; code: "INVALID_STATE" }> {
  const [company] = await db.select().from(companies).where(eq(companies.id, companyId));
  if (!company || !["UNVERIFIED", "REJECTED"].includes(company.verificationStatus)) return { ok: false, code: "INVALID_STATE" };
  const vies = company.vatId ? await checkVies(company.vatId) : null;
  await db.transaction(async (tx) => {
    const [v] = await tx
      .insert(companyVerifications)
      .values({
        companyId,
        submittedBy: userId,
        applicantNote: note,
        snapshot: {
          legalName: company.legalName,
          street: company.street,
          postalCode: company.postalCode,
          city: company.city,
          country: company.country,
          vatId: company.vatId,
          registerCourt: company.registerCourt,
          registerNumber: company.registerNumber,
          website: company.website,
          businessEmail: company.businessEmail,
          contactPerson: company.contactPerson,
        },
        viesCheckedAt: vies ? new Date() : null,
        viesValid: vies && vies.checked ? vies.valid : null,
        viesName: vies && vies.checked ? vies.name : null,
        viesAddress: vies && vies.checked ? vies.address : null,
        viesError: vies && !vies.checked ? vies.error : null,
      })
      .returning({ id: companyVerifications.id });
    if (documents.length) {
      await tx.insert(companyVerificationDocuments).values(documents.map((d) => ({ ...d, verificationId: v.id })));
    }
    await tx.update(companies).set({ verificationStatus: "PENDING_REVIEW" }).where(eq(companies.id, companyId));
    await audit(
      { actorUserId: userId, actorCompanyId: companyId, action: "verification.submitted", entityType: "company", entityId: companyId, metadata: { verificationId: v.id, vies: vies ?? null }, ip },
      tx,
    );
  });
  return { ok: true };
}

/** Admin decision. Only an administrator can set VERIFIED — never the applicant or an automated check. */
export async function decideVerification(
  verificationId: string,
  decision: "APPROVE" | "REJECT",
  note: string | null,
  adminId: string,
  ip: string | null,
) {
  return db.transaction(async (tx) => {
    const [v] = await tx.select().from(companyVerifications).where(eq(companyVerifications.id, verificationId)).for("update");
    if (!v || v.status !== "PENDING_REVIEW") return { ok: false as const };
    const now = new Date();
    await tx
      .update(companyVerifications)
      .set({ status: decision === "APPROVE" ? "APPROVED" : "REJECTED", reviewerId: adminId, reviewedAt: now, decisionNote: note })
      .where(eq(companyVerifications.id, verificationId));
    await tx
      .update(companies)
      .set(decision === "APPROVE" ? { verificationStatus: "VERIFIED", verifiedAt: now } : { verificationStatus: "REJECTED" })
      .where(eq(companies.id, v.companyId));
    await notifyCompany(
      v.companyId,
      {
        type: decision === "APPROVE" ? "VERIFICATION_APPROVED" : "VERIFICATION_REJECTED",
        params: { note: note ?? "" },
        link: "/verification",
        dedupeKey: `verification:${verificationId}`,
      },
      tx,
    );
    await audit(
      { actorUserId: adminId, action: `verification.${decision.toLowerCase()}`, entityType: "company", entityId: v.companyId, metadata: { verificationId, note }, ip },
      tx,
    );
    return { ok: true as const };
  });
}

export async function setCompanySuspended(companyId: string, suspended: boolean, adminId: string, ip: string | null) {
  const [c] = await db.select().from(companies).where(eq(companies.id, companyId));
  if (!c) return { ok: false as const };
  const next = suspended ? "SUSPENDED" : c.verifiedAt ? "VERIFIED" : "UNVERIFIED";
  await db.update(companies).set({ verificationStatus: next }).where(eq(companies.id, companyId));
  if (suspended) {
    // Sign out every member of a suspended company.
    await db.execute(sql`delete from sessions where user_id in (select user_id from company_members where company_id = ${companyId})`);
  }
  await audit({ actorUserId: adminId, action: suspended ? "company.suspended" : "company.reactivated", entityType: "company", entityId: companyId, ip });
  return { ok: true as const };
}

export async function verificationHistory(companyId: string) {
  return db
    .select()
    .from(companyVerifications)
    .where(eq(companyVerifications.companyId, companyId))
    .orderBy(desc(companyVerifications.submittedAt));
}
