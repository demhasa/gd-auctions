import type { Metadata } from "next";
import { desc, eq, inArray } from "drizzle-orm";
import { CheckCircle2, Clock, FileText, Lock, ShieldCheck, ShieldX } from "lucide-react";
import { db } from "@/lib/db";
import { companies, companyVerificationDocuments, companyVerifications, storedFiles } from "@/lib/db/schema";
import { requireCompanyPage } from "@/lib/auth/guards";
import { getI18n } from "@/lib/i18n";
import { fmt } from "@/lib/i18n/format";
import { formatDate, formatDateTime } from "@/lib/time";
import { submitVerificationAction } from "@/lib/actions/account";
import { ActionForm, SubmitButton } from "@/components/client/forms";
import { Alert, Badge, ButtonLink, Card, CardHeader, Container, Field, PageHeader, Select, Textarea } from "@/components/ui";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.verification.title };
}

export default async function VerificationPage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const { welcome } = await searchParams;
  const s = await requireCompanyPage(undefined, "/verification");
  const { t, locale } = await getI18n();
  const [[c], history] = await Promise.all([
    db.select().from(companies).where(eq(companies.id, s.company.id)),
    db.select().from(companyVerifications).where(eq(companyVerifications.companyId, s.company.id)).orderBy(desc(companyVerifications.submittedAt)),
  ]);
  const docs = history.length
    ? await db
        .select({ verificationId: companyVerificationDocuments.verificationId, docType: companyVerificationDocuments.docType, fileId: storedFiles.id, name: storedFiles.originalName })
        .from(companyVerificationDocuments)
        .innerJoin(storedFiles, eq(storedFiles.id, companyVerificationDocuments.fileId))
        .where(inArray(companyVerificationDocuments.verificationId, history.map((h) => h.id)))
    : [];
  const latest = history[0];
  const status = c.verificationStatus;
  const canSubmit = status === "UNVERIFIED" || status === "REJECTED";
  const StatusIcon = status === "VERIFIED" ? ShieldCheck : status === "PENDING_REVIEW" ? Clock : status === "REJECTED" || status === "SUSPENDED" ? ShieldX : ShieldCheck;

  return (
    <Container className="max-w-4xl py-8 sm:py-10">
      <PageHeader title={t.verification.title} subtitle={t.verification.subtitle} />
      {welcome && <Alert tone="success" className="mb-6">{t.auth.registered}</Alert>}

      <Card className="mb-6 p-6">
        <div className="flex items-start gap-4">
          <span className={`grid size-12 shrink-0 place-items-center rounded-xl ${status === "VERIFIED" ? "bg-success-50 text-success" : status === "PENDING_REVIEW" ? "bg-warning-50 text-warning" : "bg-ink-100 text-ink-600"}`}>
            <StatusIcon className="size-6" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="eyebrow">{t.verification.statusTitle}</p>
            <p className="mt-1 font-display text-[22px] font-bold text-ink-950">{t.status.verification[status as keyof typeof t.status.verification]}</p>
            <p className="mt-1 text-sm text-ink-600">
              {status === "VERIFIED" && fmt(t.verification.verifiedText, { date: formatDate(c.verifiedAt, locale) })}
              {status === "PENDING_REVIEW" && t.verification.pendingText}
              {status === "REJECTED" && fmt(t.verification.rejectedText, { note: latest?.decisionNote ?? "—" })}
              {status === "SUSPENDED" && t.verification.suspendedText}
            </p>
          </div>
        </div>
        <ol className="mt-6 grid gap-3 sm:grid-cols-3">
          {t.verification.steps.map((step, i) => (
            <li key={step} className="flex gap-3 rounded-lg bg-ink-50 p-3 text-[13px] text-ink-700">
              <span className="num grid size-6 shrink-0 place-items-center rounded-full bg-ink-950 text-[11px] font-bold text-brand">{i + 1}</span>
              {step}
            </li>
          ))}
        </ol>
      </Card>

      {canSubmit && (
        <Card className="mb-6">
          <CardHeader title={latest ? t.verification.resubmit : t.verification.submit} subtitle={t.verification.privateNotice} />
          <ActionForm action={submitVerificationAction} className="space-y-5 p-5">
            <div className="rounded-lg bg-ink-50 p-4 text-[13.5px] text-ink-700">
              <p className="font-semibold text-ink-950">{c.legalName}</p>
              <p>{c.street}, {c.postalCode} {c.city}, {c.country}</p>
              <p>{t.auth.vatId}: {c.vatId ?? "—"} · {c.registerCourt ?? "—"} {c.registerNumber ?? ""}</p>
              <ButtonLink href="/company" variant="ghost" size="sm" className="mt-2 -ml-3">{t.common.edit}</ButtonLink>
            </div>
            {[0, 1].map((i) => (
              <div key={i} className="grid gap-3 sm:grid-cols-[220px_1fr] sm:items-end">
                <Field label={t.verification.documents} name={`docType-${i}`}>
                  <Select name="docType" id={`docType-${i}`} defaultValue={i === 0 ? "TRADE_REGISTER" : "BUSINESS_REGISTRATION"}>
                    {Object.entries(t.verification.docTypes).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </Select>
                </Field>
                <input type="file" name="document" accept="application/pdf,image/jpeg,image/png" aria-label={t.verification.documents} className="block w-full text-sm text-ink-600 file:mr-3 file:rounded-md file:border-0 file:bg-ink-950 file:px-3 file:py-2 file:text-sm file:font-medium file:text-white" />
              </div>
            ))}
            <Field label={t.verification.note} name="note" optional={t.common.optional}>
              <Textarea name="note" maxLength={1000} />
            </Field>
            <p className="flex items-center gap-2 text-[12.5px] text-ink-500"><Lock className="size-3.5" />{t.verification.viesDisclaimer}</p>
            <SubmitButton variant="brand" pendingText={t.common.sending}>{latest ? t.verification.resubmit : t.verification.submit}</SubmitButton>
          </ActionForm>
        </Card>
      )}

      {history.length > 0 && (
        <Card>
          <CardHeader title={t.verification.history} />
          <ul className="divide-y divide-ink-100">
            {history.map((h) => (
              <li key={h.id} className="space-y-2 px-5 py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge tone={h.status === "APPROVED" ? "success" : h.status === "REJECTED" ? "danger" : "warning"}>
                    {h.status === "APPROVED" ? t.status.verification.VERIFIED : h.status === "REJECTED" ? t.status.verification.REJECTED : t.status.verification.PENDING_REVIEW}
                  </Badge>
                  <span className="text-[12.5px] text-ink-500">{formatDateTime(h.submittedAt, locale)}</span>
                </div>
                {h.viesCheckedAt && (
                  <p className="flex items-center gap-1.5 text-[13px] text-ink-600">
                    <CheckCircle2 className="size-3.5" /> {t.verification.viesTitle}:{" "}
                    {h.viesValid === null ? t.verification.viesUnavailable : h.viesValid ? t.verification.viesValid : t.verification.viesInvalid}
                  </p>
                )}
                {h.decisionNote && <p className="text-[13px] text-ink-700">„{h.decisionNote}“</p>}
                <div className="flex flex-wrap gap-2">
                  {docs.filter((d) => d.verificationId === h.id).map((d) => (
                    <a key={d.fileId} href={`/api/files/${d.fileId}`} className="inline-flex items-center gap-1.5 rounded-md border border-ink-200 px-2.5 py-1 text-[12.5px] hover:border-ink-400">
                      <FileText className="size-3.5" />{t.verification.docTypes[d.docType as keyof typeof t.verification.docTypes]}
                    </a>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </Container>
  );
}
