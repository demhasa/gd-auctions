import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ShoppingCart } from "lucide-react";
import { requireCompanyPage } from "@/lib/auth/guards";
import { getI18n } from "@/lib/i18n";
import { purchaseRequestsForBuyer } from "@/lib/services/dashboards";
import { formatMoney } from "@/lib/money";
import { formatDateTime } from "@/lib/time";
import { withdrawRequestAction } from "@/lib/actions/buyer";
import { ActionButton } from "@/components/client/forms";
import { Alert, Badge, ButtonLink, Card, Container, EmptyState, PageHeader } from "@/components/ui";
import { BuyerNav } from "../nav";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.buyer.purchaseRequests };
}

const tone = (s: string) =>
  s === "ACCEPTED" || s === "COMPLETED" ? "success" : s === "REJECTED" || s === "CANCELLED" ? "danger" : s === "INFO_REQUESTED" ? "warning" : "neutral";

export default async function PurchasesPage() {
  const s = await requireCompanyPage("BUYER", "/buyer/purchases");
  const { t, locale } = await getI18n();
  const requests = await purchaseRequestsForBuyer(s.company.id);
  return (
    <Container className="py-8 sm:py-10">
      <PageHeader eyebrow={s.company.legalName} title={t.buyer.purchaseRequests} subtitle={t.purchase.notice} />
      <BuyerNav t={t} active="/buyer/purchases" />
      {requests.length === 0 ? (
        <EmptyState icon={ShoppingCart} title={t.buyer.noRequests} action={<ButtonLink href="/marketplace?saleType=FIXED_PRICE">{t.landing.ctaBrowse}</ButtonLink>} />
      ) : (
        <div className="space-y-4">
          {requests.map((r) => (
            <Card key={r.id} className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
              <Link href={`/machines/${r.machinery_id}`} className="relative aspect-[4/3] w-full shrink-0 overflow-hidden rounded-lg bg-ink-100 sm:w-36">
                {r.image_url && <Image src={r.image_url} alt="" fill sizes="144px" className="object-cover" />}
              </Link>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={tone(r.status)}>{t.status.purchase[r.status as keyof typeof t.status.purchase]}</Badge>
                  <Badge>{r.kind === "OFFER" ? t.purchase.makeOffer : t.purchase.requestBuy}</Badge>
                </div>
                <Link href={`/machines/${r.machinery_id}`} className="mt-1.5 block truncate font-semibold text-ink-950 hover:underline">
                  {r.title}
                </Link>
                <p className="text-[13px] text-ink-500">
                  {r.company_name} · {formatDateTime(r.created_at, locale)}
                </p>
                {r.message && <p className="mt-2 text-[13.5px] text-ink-700">„{r.message}“</p>}
                {r.seller_note && (
                  <Alert tone={r.status === "INFO_REQUESTED" ? "warning" : "info"} className="mt-3">
                    <span className="font-medium">{t.manage.sellerNote}:</span> {r.seller_note}
                  </Alert>
                )}
              </div>
              <div className="flex shrink-0 flex-col items-start gap-2 sm:items-end">
                <p className="num font-display text-[20px] font-bold text-ink-950">{formatMoney(r.offered_price, locale)}</p>
                <p className="text-[12px] text-ink-500">{t.common.exclVat}</p>
                <div className="flex gap-2">
                  {r.status === "ACCEPTED" && <ButtonLink href="/messages" size="sm">{t.nav.messages}</ButtonLink>}
                  {r.status === "INFO_REQUESTED" && <ButtonLink href="/messages" size="sm" variant="brand">{t.buyer.reply}</ButtonLink>}
                  {["PENDING", "INFO_REQUESTED"].includes(r.status) && (
                    <ActionButton action={withdrawRequestAction} fields={{ id: r.id }} confirm={t.buyer.withdrawConfirm}>
                      {t.buyer.withdraw}
                    </ActionButton>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </Container>
  );
}
