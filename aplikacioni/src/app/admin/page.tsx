import Link from "next/link";
import { sql } from "drizzle-orm";
import { Activity, AlertTriangle, BadgeCheck, Flag, Gavel, Mail, Wallet } from "lucide-react";
import { db } from "@/lib/db";
import { getI18n } from "@/lib/i18n";
import { formatMoney } from "@/lib/money";
import { formatDateTime } from "@/lib/time";
import { emailStats } from "@/lib/services/email";
import { closeExpiredAction } from "@/lib/actions/admin";
import { ActionButton } from "@/components/client/forms";
import { Countdown } from "@/components/client/countdown";
import { Badge, Card, CardHeader, Stat } from "@/components/ui";

export default async function AdminOverview() {
  const { t, locale } = await getI18n();
  const [[stats], live, recent, mail] = await Promise.all([
    db
      .execute<{ pending: number; flags: number; reports: number; live: number; bids24: number; gmv: string | null; companies: number; users: number }>(sql`
      select
        (select count(*)::int from companies where verification_status = 'PENDING_REVIEW') as pending,
        (select count(*)::int from suspicious_activity where status = 'OPEN') as flags,
        (select count(*)::int from reports where status = 'OPEN') as reports,
        (select count(*)::int from auctions where status = 'ACTIVE' and starts_at <= now()) as live,
        (select count(*)::int from bids where created_at > now() - interval '24 hours') as bids24,
        (select sum(agreed_price) from transactions where status in ('PENDING_AGREEMENT','COMPLETED')) as gmv,
        (select count(*)::int from companies) as companies,
        (select count(*)::int from users) as users`)
      .then((r) => r.rows),
    db.execute<{ id: string; machinery_id: string; title: string; ends_at: string; current_price: string | null; bid_count: number; seller: string }>(sql`
      select a.id, a.machinery_id, m.title, a.ends_at, a.current_price, a.bid_count, c.legal_name as seller
      from auctions a join machinery m on m.id = a.machinery_id join companies c on c.id = a.seller_company_id
      where a.status = 'ACTIVE' order by a.ends_at asc limit 10`).then((r) => r.rows),
    db.execute<{ action: string; entity_type: string; created_at: string; actor: string | null }>(sql`
      select l.action, l.entity_type, l.created_at, u.email as actor from audit_logs l left join users u on u.id = l.actor_user_id
      order by l.id desc limit 10`).then((r) => r.rows),
    emailStats(),
  ]);
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label={t.admin.pendingVerifications} value={stats.pending} icon={BadgeCheck} href="/admin/companies?status=PENDING_REVIEW" accent={stats.pending > 0} />
        <Stat label={t.admin.openFlags} value={stats.flags} icon={AlertTriangle} href="/admin/fraud" accent={stats.flags > 0} />
        <Stat label={t.admin.openReports} value={stats.reports} icon={Flag} href="/admin/reports" />
        <Stat label={t.admin.liveAuctions} value={stats.live} icon={Gavel} href="/admin/listings" />
        <Stat label={t.admin.totalBids} value={stats.bids24} icon={Activity} />
        <Stat label={t.admin.gmv} value={formatMoney(stats.gmv ?? "0", locale)} icon={Wallet} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title={t.admin.liveAuctions} action={<ActionButton action={closeExpiredAction}>{t.admin.closeExpired}</ActionButton>} />
          <ul className="divide-y divide-ink-100">
            {live.map((a) => (
              <li key={a.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <Link href={`/machines/${a.machinery_id}`} className="block truncate font-medium hover:underline">{a.title}</Link>
                  <p className="text-[12.5px] text-ink-500">{a.seller} · {a.bid_count} {t.seller.bids}</p>
                </div>
                <div className="text-right">
                  <p className="num font-semibold">{formatMoney(a.current_price, locale)}</p>
                  <Countdown to={new Date(a.ends_at).toISOString()} endedLabel={t.market.ended} compact className="text-[12px] text-ink-500" />
                </div>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <CardHeader title={t.admin.audit} action={<Link href="/admin/audit" className="text-[13px] font-medium text-ink-600">{t.common.viewAll}</Link>} />
          <ul className="divide-y divide-ink-100">
            {recent.map((r, i) => (
              <li key={i} className="flex items-center justify-between gap-3 px-5 py-2.5 text-[13px]">
                <span><Badge>{r.action}</Badge> <span className="text-ink-500">{r.actor ?? "system"}</span></span>
                <span className="shrink-0 text-[12px] text-ink-400">{formatDateTime(r.created_at, locale)}</span>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-2 border-t border-ink-100 px-5 py-3 text-[12.5px] text-ink-500">
            <Mail className="size-3.5" /> E-mail outbox:
            {mail.length === 0 ? " —" : mail.map((m) => <Badge key={m.status}>{m.status}: {m.n}</Badge>)}
          </div>
        </Card>
      </div>
      <p className="text-[12.5px] text-ink-500">{stats.companies} {t.admin.companies} · {stats.users} {t.admin.users}</p>
    </div>
  );
}
