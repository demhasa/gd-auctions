import type { Metadata } from "next";
import Link from "next/link";
import { Inbox } from "lucide-react";
import { requireCompanyPage } from "@/lib/auth/guards";
import { getI18n } from "@/lib/i18n";
import { purchaseRequestsForSeller } from "@/lib/services/dashboards";
import { formatMoney } from "@/lib/money";
import { formatDateTime } from "@/lib/time";
import { Badge, ButtonLink, Card, Container, EmptyState, PageHeader } from "@/components/ui";
import { SellerNav } from "../shared";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.manage.requestsTitle };
}

export default async function SellerRequestsPage() {
  const s = await requireCompanyPage("SELLER", "/seller/requests");
  const { t, locale } = await getI18n();
  const requests = await purchaseRequestsForSeller(s.company.id);
  const open = requests.filter((r) => ["PENDING", "INFO_REQUESTED"].includes(r.status)).length;
  return (
    <Container className="py-8 sm:py-10">
      <PageHeader eyebrow={s.company.legalName} title={t.manage.requestsTitle} subtitle={t.purchase.notice} />
      <SellerNav t={t} active="/seller/requests" counts={{ requests: open }} />
      {requests.length === 0 ? (
        <EmptyState icon={Inbox} title={t.manage.noRequests} />
      ) : (
        <Card className="divide-y divide-ink-100">
          {requests.map((r) => (
            <div key={r.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <Link href={`/seller/listings/${r.machinery_id}`} className="block truncate font-semibold text-ink-950 hover:underline">{r.title}</Link>
                <p className="text-[13px] text-ink-500">{r.company_name} · {formatDateTime(r.created_at, locale)}</p>
                {r.message && <p className="mt-1 line-clamp-2 text-[13px] text-ink-700">„{r.message}“</p>}
              </div>
              <div className="flex items-center gap-4">
                <div className="text-right">
                  <p className="num font-display text-[18px] font-bold">{formatMoney(r.offered_price, locale)}</p>
                  <Badge tone={r.status === "ACCEPTED" || r.status === "COMPLETED" ? "success" : ["PENDING", "INFO_REQUESTED"].includes(r.status) ? "warning" : "neutral"}>
                    {t.status.purchase[r.status as keyof typeof t.status.purchase]}
                  </Badge>
                </div>
                <ButtonLink href={`/seller/listings/${r.machinery_id}`} size="sm" variant="secondary">{t.seller.manage}</ButtonLink>
              </div>
            </div>
          ))}
        </Card>
      )}
    </Container>
  );
}
