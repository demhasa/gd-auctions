import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { companies, VERIFICATION_STATUSES } from "@/lib/db/schema";
import { getI18n } from "@/lib/i18n";
import { formatDate } from "@/lib/time";
import { Badge, Card, cn } from "@/components/ui";

const tone = (s: string) => (s === "VERIFIED" ? "success" : s === "PENDING_REVIEW" ? "warning" : s === "REJECTED" || s === "SUSPENDED" ? "danger" : "neutral");

export default async function AdminCompanies({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  const { t, locale } = await getI18n();
  const filter = (VERIFICATION_STATUSES as readonly string[]).includes(status ?? "") ? status! : null;
  const list = await db
    .select()
    .from(companies)
    .where(filter ? eq(companies.verificationStatus, filter) : undefined)
    .orderBy(desc(companies.createdAt));
  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-2">
        {[null, ...VERIFICATION_STATUSES].map((s) => (
          <Link key={s ?? "all"} href={s ? `/admin/companies?status=${s}` : "/admin/companies"} className={cn("rounded-full border px-3 py-1 text-[13px] font-medium", filter === s ? "border-ink-950 bg-ink-950 text-white" : "border-ink-200 bg-white text-ink-700")}>
            {s ? t.status.verification[s] : t.common.all}
          </Link>
        ))}
      </div>
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-[14px]">
          <thead className="bg-ink-50 text-left text-[12px] font-semibold tracking-wide text-ink-500 uppercase">
            <tr><th className="px-5 py-3">{t.common.company}</th><th className="px-3 py-3">Role</th><th className="px-3 py-3">{t.auth.vatId}</th><th className="px-3 py-3">{t.common.status}</th><th className="px-3 py-3">{t.common.date}</th><th className="px-5 py-3" /></tr>
          </thead>
          <tbody className="divide-y divide-ink-100">
            {list.map((c) => (
              <tr key={c.id}>
                <td className="px-5 py-3"><p className="font-medium text-ink-950">{c.legalName}</p><p className="text-[12.5px] text-ink-500">{c.postalCode} {c.city}, {c.country}</p></td>
                <td className="px-3 py-3"><Badge>{c.role}</Badge></td>
                <td className="num px-3 py-3 text-ink-600">{c.vatId ?? "—"}</td>
                <td className="px-3 py-3"><Badge tone={tone(c.verificationStatus)}>{t.status.verification[c.verificationStatus as keyof typeof t.status.verification]}</Badge></td>
                <td className="num px-3 py-3 text-ink-600">{formatDate(c.createdAt, locale)}</td>
                <td className="px-5 py-3 text-right"><Link href={`/admin/companies/${c.id}`} className="link text-sm">{t.common.details}</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
