import { notFound } from "next/navigation";
import { desc, eq, inArray } from "drizzle-orm";
import { FileText } from "lucide-react";
import { db } from "@/lib/db";
import { companies, companyMembers, companyVerificationDocuments, companyVerifications, storedFiles, suspiciousActivity, users } from "@/lib/db/schema";
import { getI18n } from "@/lib/i18n";
import { formatDateTime } from "@/lib/time";
import { suspendCompanyAction, suspendUserAction, verificationDecisionAction } from "@/lib/actions/admin";
import { ActionButton, ActionForm, SubmitButton } from "@/components/client/forms";
import { Alert, Badge, Card, CardHeader, KeyValue, Textarea } from "@/components/ui";

export default async function AdminCompanyDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { t, locale } = await getI18n();
  const [c] = await db.select().from(companies).where(eq(companies.id, id));
  if (!c) notFound();
  const [history, members, flags] = await Promise.all([
    db.select().from(companyVerifications).where(eq(companyVerifications.companyId, id)).orderBy(desc(companyVerifications.submittedAt)),
    db.select({ id: users.id, name: users.fullName, email: users.email, status: users.status, lastLoginAt: users.lastLoginAt }).from(companyMembers).innerJoin(users, eq(users.id, companyMembers.userId)).where(eq(companyMembers.companyId, id)),
    db.select().from(suspiciousActivity).where(eq(suspiciousActivity.companyId, id)).orderBy(desc(suspiciousActivity.createdAt)),
  ]);
  const docs = history.length
    ? await db
        .select({ verificationId: companyVerificationDocuments.verificationId, docType: companyVerificationDocuments.docType, fileId: storedFiles.id, name: storedFiles.originalName })
        .from(companyVerificationDocuments)
        .innerJoin(storedFiles, eq(storedFiles.id, companyVerificationDocuments.fileId))
        .where(inArray(companyVerificationDocuments.verificationId, history.map((h) => h.id)))
    : [];
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="space-y-6">
        <Card>
          <CardHeader title={c.legalName} subtitle={`${c.role} · ${t.status.verification[c.verificationStatus as keyof typeof t.status.verification]}`} />
          <div className="px-5 pb-3">
            <KeyValue
              items={[
                { label: t.auth.street, value: `${c.street}, ${c.postalCode} ${c.city}, ${c.country}` },
                { label: t.auth.vatId, value: c.vatId ?? "—" },
                { label: t.auth.registerCourt, value: `${c.registerCourt ?? "—"} ${c.registerNumber ?? ""}` },
                { label: t.auth.businessEmail, value: c.businessEmail },
                { label: t.auth.phone, value: c.phone ?? "—" },
                { label: t.auth.contactPerson, value: c.contactPerson },
                { label: t.auth.website, value: c.website ?? "—" },
              ]}
            />
          </div>
        </Card>
        {history.map((h) => (
          <Card key={h.id}>
            <CardHeader title={`${t.verification.history} · ${formatDateTime(h.submittedAt, locale)}`} action={<Badge tone={h.status === "APPROVED" ? "success" : h.status === "REJECTED" ? "danger" : "warning"}>{h.status}</Badge>} />
            <div className="space-y-4 p-5 text-sm">
              <pre className="overflow-x-auto rounded-lg bg-ink-50 p-3 text-[12px] text-ink-700">{JSON.stringify(h.snapshot, null, 2)}</pre>
              {h.applicantNote && <p className="text-ink-700">„{h.applicantNote}“</p>}
              <Alert tone={h.viesValid ? "success" : h.viesValid === false ? "warning" : "info"} title={t.verification.viesTitle}>
                {h.viesValid === null ? `${t.verification.viesUnavailable}${h.viesError ? ` (${h.viesError})` : ""}` : h.viesValid ? t.verification.viesValid : t.verification.viesInvalid}
                {h.viesName && <p>{h.viesName} — {h.viesAddress}</p>}
                <p className="mt-1 text-[12px] text-ink-500">{t.verification.viesDisclaimer}</p>
              </Alert>
              <div className="flex flex-wrap gap-2">
                {docs.filter((d) => d.verificationId === h.id).map((d) => (
                  <a key={d.fileId} href={`/api/files/${d.fileId}`} className="inline-flex items-center gap-1.5 rounded-md border border-ink-200 px-2.5 py-1 text-[12.5px] hover:border-ink-400">
                    <FileText className="size-3.5" /> {t.verification.docTypes[d.docType as keyof typeof t.verification.docTypes]} · {d.name}
                  </a>
                ))}
              </div>
              {h.status === "PENDING_REVIEW" ? (
                <ActionForm action={verificationDecisionAction} className="space-y-3 border-t border-ink-100 pt-4">
                  <input type="hidden" name="id" value={h.id} />
                  <Textarea name="note" placeholder={t.admin.decisionNote} aria-label={t.admin.decisionNote} className="min-h-16" />
                  <div className="flex gap-2">
                    <SubmitButton variant="brand" name="decision" value="APPROVE">{t.admin.approve}</SubmitButton>
                    <SubmitButton variant="danger" name="decision" value="REJECT">{t.admin.reject}</SubmitButton>
                  </div>
                </ActionForm>
              ) : (
                h.decisionNote && <p className="text-[13px] text-ink-500">{t.admin.decisionNote}: {h.decisionNote} · {formatDateTime(h.reviewedAt, locale)}</p>
              )}
            </div>
          </Card>
        ))}
      </div>
      <div className="space-y-6">
        <Card className="space-y-3 p-5">
          {c.verificationStatus === "SUSPENDED" ? (
            <ActionButton action={suspendCompanyAction} fields={{ id, suspend: "0" }} size="md">{t.admin.reactivate}</ActionButton>
          ) : (
            <ActionButton action={suspendCompanyAction} fields={{ id, suspend: "1" }} variant="danger" size="md" confirm={`${t.admin.suspend}?`}>{t.admin.suspend}</ActionButton>
          )}
        </Card>
        <Card>
          <CardHeader title={t.company.members} />
          <ul className="divide-y divide-ink-100">
            {members.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-2 px-5 py-3 text-sm">
                <div className="min-w-0"><p className="truncate font-medium">{m.name}</p><p className="truncate text-[12px] text-ink-500">{m.email}</p></div>
                <ActionButton action={suspendUserAction} fields={{ id: m.id, suspend: m.status === "ACTIVE" ? "1" : "0" }} variant={m.status === "ACTIVE" ? "ghost" : "secondary"}>
                  {m.status === "ACTIVE" ? t.admin.suspend : t.admin.reactivate}
                </ActionButton>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <CardHeader title={t.admin.fraud} />
          <ul className="divide-y divide-ink-100">
            {flags.length === 0 && <li className="px-5 py-4 text-sm text-ink-500">{t.admin.noFlags}</li>}
            {flags.map((f) => (
              <li key={f.id} className="px-5 py-3 text-[13px]">
                <Badge tone={f.severity === "HIGH" ? "danger" : f.severity === "MEDIUM" ? "warning" : "neutral"}>{t.admin.rules[f.rule as keyof typeof t.admin.rules] ?? f.rule}</Badge>
                <span className="ml-2 text-ink-500">{f.status} · {formatDateTime(f.createdAt, locale)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
