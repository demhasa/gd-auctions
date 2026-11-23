import { desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { auditLogs, companies, users } from "@/lib/db/schema";
import { getI18n } from "@/lib/i18n";
import { formatTimeWithSeconds } from "@/lib/time";
import { Badge, Card } from "@/components/ui";

/** Append-only audit trail (UPDATE/DELETE are blocked by a database trigger). */
export default async function AuditLog() {
  const { t, locale } = await getI18n();
  const rows = await db
    .select({ l: auditLogs, user: users.email, company: companies.legalName })
    .from(auditLogs)
    .leftJoin(users, eq(users.id, auditLogs.actorUserId))
    .leftJoin(companies, eq(companies.id, auditLogs.actorCompanyId))
    .orderBy(desc(auditLogs.id))
    .limit(300);
  return (
    <Card className="overflow-x-auto">
      <table className="w-full min-w-[900px] text-[13px]">
        <thead className="bg-ink-50 text-left text-[12px] font-semibold tracking-wide text-ink-500 uppercase">
          <tr><th className="px-4 py-3">{t.common.date}</th><th className="px-3 py-3">{t.admin.action}</th><th className="px-3 py-3">{t.admin.entity}</th><th className="px-3 py-3">{t.admin.actor}</th><th className="px-4 py-3">Metadata</th></tr>
        </thead>
        <tbody className="divide-y divide-ink-100">
          {rows.map(({ l, user, company }) => (
            <tr key={l.id} className="align-top">
              <td className="num px-4 py-2.5 whitespace-nowrap text-ink-500">{formatTimeWithSeconds(l.createdAt, locale)}</td>
              <td className="px-3 py-2.5"><Badge>{l.action}</Badge></td>
              <td className="px-3 py-2.5 text-ink-600">{l.entityType} {l.entityId ? <span className="num text-ink-400">{l.entityId.slice(0, 8)}</span> : null}</td>
              <td className="px-3 py-2.5 text-ink-700">{user ?? "system"}{company && <span className="block text-ink-400">{company}</span>}{l.ip && <span className="block text-ink-400">{l.ip}</span>}</td>
              <td className="max-w-sm truncate px-4 py-2.5 font-mono text-[11.5px] text-ink-500">{JSON.stringify(l.metadata)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
