import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { ShieldCheck } from "lucide-react";
import { db } from "@/lib/db";
import { companies, suspiciousActivity, users } from "@/lib/db/schema";
import { getI18n } from "@/lib/i18n";
import { formatDateTime } from "@/lib/time";
import { reviewFlagAction } from "@/lib/actions/admin";
import { ActionForm, SubmitButton } from "@/components/client/forms";
import { Alert, Badge, Card, EmptyState, Input } from "@/components/ui";

export default async function FraudQueue() {
  const { t, locale } = await getI18n();
  const reviewer = alias(users, "reviewer");
  const rows = await db
    .select({ f: suspiciousActivity, company: companies.legalName, companyId: companies.id, user: users.email, reviewer: reviewer.email })
    .from(suspiciousActivity)
    .leftJoin(companies, eq(companies.id, suspiciousActivity.companyId))
    .leftJoin(users, eq(users.id, suspiciousActivity.userId))
    .leftJoin(reviewer, eq(reviewer.id, suspiciousActivity.reviewedBy))
    .orderBy(desc(suspiciousActivity.createdAt))
    .limit(200);
  const open = rows.filter((r) => r.f.status === "OPEN");
  const closed = rows.filter((r) => r.f.status !== "OPEN");
  return (
    <div className="space-y-6">
      <Alert tone="info">{t.admin.fraudNotice}</Alert>
      {open.length === 0 ? (
        <EmptyState icon={ShieldCheck} title={t.admin.noFlags} />
      ) : (
        <div className="space-y-3">
          {open.map(({ f, company, companyId, user }) => (
            <Card key={f.id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={f.severity === "HIGH" ? "danger" : f.severity === "MEDIUM" ? "warning" : "neutral"}>{f.severity}</Badge>
                    <span className="font-semibold text-ink-950">{t.admin.rules[f.rule as keyof typeof t.admin.rules] ?? f.rule}</span>
                  </div>
                  <p className="mt-1 text-[13px] text-ink-600">
                    {companyId ? <Link href={`/admin/companies/${companyId}`} className="link">{company}</Link> : "—"} · {user ?? "—"} · {formatDateTime(f.createdAt, locale)}
                  </p>
                  {f.entityType === "auction" && f.entityId && <p className="text-[12.5px] text-ink-500">auction {f.entityId.slice(0, 8)}</p>}
                  {f.entityType === "machinery" && f.entityId && <Link href={`/machines/${f.entityId}`} className="text-[12.5px] text-ink-500 underline">listing</Link>}
                </div>
                <pre className="max-w-md overflow-x-auto rounded-lg bg-ink-50 p-2 text-[11.5px] text-ink-600">{JSON.stringify(f.details)}</pre>
              </div>
              <ActionForm action={reviewFlagAction} className="mt-4 flex flex-wrap gap-2" showSuccess={false}>
                <input type="hidden" name="id" value={f.id} />
                <Input name="note" placeholder={t.admin.reviewNote} aria-label={t.admin.reviewNote} className="h-9 max-w-sm flex-1 py-1 text-sm" />
                <SubmitButton name="status" value="DISMISSED" variant="secondary" size="sm">{t.admin.dismiss}</SubmitButton>
                <SubmitButton name="status" value="CONFIRMED" variant="danger" size="sm">{t.admin.confirmFlag}</SubmitButton>
              </ActionForm>
            </Card>
          ))}
        </div>
      )}
      {closed.length > 0 && (
        <Card className="divide-y divide-ink-100">
          {closed.map(({ f, company, reviewer: rv }) => (
            <div key={f.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-[13px]">
              <span><Badge>{f.status}</Badge> {t.admin.rules[f.rule as keyof typeof t.admin.rules] ?? f.rule} · {company ?? "—"}</span>
              <span className="text-ink-500">{rv} · {f.reviewNote ?? ""} · {formatDateTime(f.reviewedAt, locale)}</span>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
