import Link from "next/link";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { getI18n } from "@/lib/i18n";
import { formatMoney } from "@/lib/money";
import { confirmInspectionAction, removeListingAction, restoreListingAction } from "@/lib/actions/admin";
import { ActionButton, ActionForm, SubmitButton } from "@/components/client/forms";
import { Badge, Card, Input } from "@/components/ui";

export default async function AdminListings() {
  const { t, locale } = await getI18n();
  const rows = await db
    .execute<{
      id: string;
      title: string;
      status: string;
      sale_type: string;
      seller: string;
      price: string | null;
      bid_count: number;
      inspection_id: string | null;
      inspection_source: string | null;
      inspection_confirmed: boolean;
      inspector: string | null;
      reports: number;
    }>(sql`
    select m.id, m.title, m.status, m.sale_type, c.legal_name as seller,
      coalesce(a.current_price, a.starting_price, m.fixed_price) as price, coalesce(a.bid_count, 0) as bid_count,
      i.id as inspection_id, i.source as inspection_source, (i.platform_confirmed_at is not null) as inspection_confirmed,
      concat_ws(' · ', i.inspector_name, i.inspector_organization) as inspector,
      (select count(*)::int from reports r where r.target_id = m.id and r.status = 'OPEN') as reports
    from machinery m join companies c on c.id = m.seller_company_id
    left join lateral (select * from auctions ax where ax.machinery_id = m.id order by ax.created_at desc limit 1) a on true
    left join inspections i on i.machinery_id = m.id
    order by m.created_at desc limit 300`)
    .then((r) => r.rows);
  return (
    <Card className="overflow-x-auto">
      <table className="w-full min-w-[960px] text-[14px]">
        <thead className="bg-ink-50 text-left text-[12px] font-semibold tracking-wide text-ink-500 uppercase">
          <tr><th className="px-5 py-3">{t.seller.listingTitle}</th><th className="px-3 py-3">{t.common.status}</th><th className="px-3 py-3 text-right">{t.purchase.price}</th><th className="px-3 py-3">{t.inspection.title}</th><th className="px-5 py-3">{t.common.actions}</th></tr>
        </thead>
        <tbody className="divide-y divide-ink-100">
          {rows.map((r) => (
            <tr key={r.id} className="align-top">
              <td className="px-5 py-3">
                <Link href={`/machines/${r.id}`} className="font-medium text-ink-950 hover:underline">{r.title}</Link>
                <p className="text-[12.5px] text-ink-500">{r.seller} · {t.saleTypes[r.sale_type as "AUCTION" | "FIXED_PRICE"]} · {r.bid_count} {t.seller.bids}</p>
                {r.reports > 0 && <Badge tone="danger" className="mt-1">{r.reports} {t.admin.openReports}</Badge>}
              </td>
              <td className="px-3 py-3"><Badge tone={r.status === "REMOVED" ? "danger" : r.status === "ACTIVE" ? "success" : "neutral"}>{t.status.listing[r.status as keyof typeof t.status.listing]}</Badge></td>
              <td className="num px-3 py-3 text-right">{formatMoney(r.price, locale)}</td>
              <td className="px-3 py-3 text-[13px]">
                {r.inspection_source === "INDEPENDENT" ? (
                  <div className="space-y-1">
                    <Badge tone={r.inspection_confirmed ? "info" : "warning"}>{r.inspection_confirmed ? t.inspection.sourceIndependent : t.inspection.sourceIndependentUnconfirmed}</Badge>
                    <p className="text-ink-500">{r.inspector}</p>
                    <ActionButton action={confirmInspectionAction} fields={{ id: r.inspection_id!, confirm: r.inspection_confirmed ? "0" : "1" }}>
                      {r.inspection_confirmed ? t.common.remove : t.admin.confirmInspection}
                    </ActionButton>
                  </div>
                ) : r.inspection_source === "SELLER" ? (
                  <Badge>{t.inspection.sourceSeller}</Badge>
                ) : (
                  "—"
                )}
              </td>
              <td className="px-5 py-3">
                {r.status === "REMOVED" ? (
                  <ActionButton action={restoreListingAction} fields={{ id: r.id }}>{t.admin.restoreListing}</ActionButton>
                ) : (
                  <ActionForm action={removeListingAction} className="flex gap-2" showSuccess={false}>
                    <input type="hidden" name="id" value={r.id} />
                    <Input name="reason" placeholder={t.admin.removeReason} aria-label={t.admin.removeReason} className="h-8 w-40 py-1 text-[13px]" required />
                    <SubmitButton variant="danger" size="sm" confirm={`${t.admin.removeListing}?`}>{t.admin.removeListing}</SubmitButton>
                  </ActionForm>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
