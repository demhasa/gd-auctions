import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { Flag } from "lucide-react";
import { db } from "@/lib/db";
import { companies, reports } from "@/lib/db/schema";
import { getI18n } from "@/lib/i18n";
import { formatDateTime } from "@/lib/time";
import { resolveReportAction } from "@/lib/actions/admin";
import { ActionForm, SubmitButton } from "@/components/client/forms";
import { Badge, Card, EmptyState, Input } from "@/components/ui";

export default async function AdminReports() {
  const { t, locale } = await getI18n();
  const rows = await db
    .select({ r: reports, company: companies.legalName })
    .from(reports)
    .leftJoin(companies, eq(companies.id, reports.reporterCompanyId))
    .orderBy(desc(reports.createdAt))
    .limit(200);
  if (rows.length === 0) return <EmptyState icon={Flag} title={t.admin.noReports} />;
  return (
    <div className="space-y-3">
      {rows.map(({ r, company }) => (
        <Card key={r.id} className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Badge tone={r.status === "OPEN" ? "warning" : "neutral"}>{r.status}</Badge>
              <Badge>{r.targetType}</Badge>
              {r.targetType === "LISTING" && <Link href={`/machines/${r.targetId}`} className="link text-sm">{t.common.view}</Link>}
            </div>
            <span className="text-[12.5px] text-ink-500">{company ?? "—"} · {formatDateTime(r.createdAt, locale)}</span>
          </div>
          <p className="mt-3 text-[14px] text-ink-800">{r.reason}</p>
          {r.status === "OPEN" ? (
            <ActionForm action={resolveReportAction} className="mt-4 flex flex-wrap gap-2" showSuccess={false}>
              <input type="hidden" name="id" value={r.id} />
              <Input name="note" placeholder={t.admin.reviewNote} aria-label={t.admin.reviewNote} className="h-9 max-w-sm flex-1 py-1 text-sm" />
              <SubmitButton name="status" value="DISMISSED" variant="secondary" size="sm">{t.admin.dismiss}</SubmitButton>
              <SubmitButton name="status" value="RESOLVED" size="sm">{t.admin.confirmFlag}</SubmitButton>
            </ActionForm>
          ) : (
            r.resolutionNote && <p className="mt-2 text-[13px] text-ink-500">{r.resolutionNote}</p>
          )}
        </Card>
      ))}
    </div>
  );
}
