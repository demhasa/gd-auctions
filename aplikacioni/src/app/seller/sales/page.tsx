import type { Metadata } from "next";
import Link from "next/link";
import { Receipt } from "lucide-react";
import { requireCompanyPage } from "@/lib/auth/guards";
import { getI18n } from "@/lib/i18n";
import { sellerSales } from "@/lib/services/dashboards";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/time";
import { Badge, Card, Container, EmptyState, PageHeader } from "@/components/ui";
import { SellerNav } from "../shared";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.seller.salesHistory };
}

export default async function SalesPage() {
  const s = await requireCompanyPage("SELLER", "/seller/sales");
  const { t, locale } = await getI18n();
  const sales = await sellerSales(s.company.id);
  return (
    <Container className="py-8 sm:py-10">
      <PageHeader eyebrow={s.company.legalName} title={t.seller.salesHistory} subtitle={t.landing.disclaimer} />
      <SellerNav t={t} active="/seller/sales" />
      {sales.length === 0 ? (
        <EmptyState icon={Receipt} title={t.seller.noActivity} />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-[14px]">
            <thead className="bg-ink-50 text-left text-[12px] font-semibold tracking-wide text-ink-500 uppercase">
              <tr>
                <th className="px-5 py-3">{t.seller.listingTitle}</th>
                <th className="px-3 py-3">{t.common.company}</th>
                <th className="px-3 py-3">{t.common.status}</th>
                <th className="px-3 py-3">{t.common.date}</th>
                <th className="px-5 py-3 text-right">{t.purchase.price}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {sales.map((x) => (
                <tr key={x.id}>
                  <td className="px-5 py-3"><Link href={`/seller/listings/${x.machinery_id}`} className="font-medium text-ink-950 hover:underline">{x.title}</Link></td>
                  <td className="px-3 py-3 text-ink-700">{x.buyer}</td>
                  <td className="px-3 py-3"><Badge tone={x.status === "COMPLETED" ? "success" : "brand"}>{t.status.transaction[x.status as keyof typeof t.status.transaction]}</Badge></td>
                  <td className="num px-3 py-3 text-ink-600">{formatDate(x.completed_at ?? x.created_at, locale)}</td>
                  <td className="num px-5 py-3 text-right font-semibold">{formatMoney(x.agreed_price, locale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </Container>
  );
}
