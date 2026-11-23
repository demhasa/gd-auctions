import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Plus, Truck } from "lucide-react";
import { requireCompanyPage } from "@/lib/auth/guards";
import { getI18n } from "@/lib/i18n";
import { sellerListings } from "@/lib/services/dashboards";
import { formatMoney } from "@/lib/money";
import { formatDateTime, formatNumber } from "@/lib/time";
import { Badge, ButtonLink, Card, Container, EmptyState, PageHeader } from "@/components/ui";
import { SellerNav } from "../shared";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.seller.myListings };
}

const statusTone = (s: string) => (s === "ACTIVE" ? "success" : s === "RESERVED" ? "brand" : s === "SOLD" ? "dark" : s === "REMOVED" ? "danger" : "neutral");

export default async function SellerListingsPage() {
  const s = await requireCompanyPage("SELLER", "/seller/listings");
  const { t, locale } = await getI18n();
  const listings = await sellerListings(s.company.id);
  return (
    <Container className="py-8 sm:py-10">
      <PageHeader
        eyebrow={s.company.legalName}
        title={t.seller.myListings}
        actions={<ButtonLink href="/seller/listings/new" variant="brand"><Plus className="size-4" /> {t.seller.newListing}</ButtonLink>}
      />
      <SellerNav t={t} active="/seller/listings" />
      {listings.length === 0 ? (
        <EmptyState icon={Truck} title={t.seller.noListings} action={<ButtonLink href="/seller/listings/new">{t.seller.newListing}</ButtonLink>} />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-[14px]">
              <thead className="bg-ink-50 text-[12px] font-semibold tracking-wide text-ink-500 uppercase">
                <tr>
                  <th className="px-5 py-3">{t.seller.listingTitle}</th>
                  <th className="px-3 py-3">{t.common.status}</th>
                  <th className="px-3 py-3 text-right">{t.seller.price}</th>
                  <th className="px-3 py-3 text-right">{t.seller.bids}</th>
                  <th className="px-3 py-3 text-right">{t.seller.views}</th>
                  <th className="px-3 py-3">{t.seller.ends}</th>
                  <th className="px-5 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {listings.map((l) => (
                  <tr key={l.id} className="hover:bg-ink-50/60">
                    <td className="px-5 py-3">
                      <Link href={`/seller/listings/${l.id}`} className="flex items-center gap-3">
                        <span className="relative aspect-[4/3] w-16 shrink-0 overflow-hidden rounded-md bg-ink-100">
                          {l.image_url && <Image src={l.image_url} alt="" fill sizes="64px" className="object-cover" />}
                        </span>
                        <span className="min-w-0">
                          <span className="line-clamp-1 font-semibold text-ink-950">{l.title}</span>
                          <span className="text-[12px] text-ink-500">{t.saleTypes[l.sale_type as "AUCTION" | "FIXED_PRICE"]}</span>
                        </span>
                      </Link>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-col items-start gap-1">
                        <Badge tone={statusTone(l.status)}>{t.status.listing[l.status as keyof typeof t.status.listing]}</Badge>
                        {l.auction_status === "CLOSED" && l.seller_decision === "PENDING" && <Badge tone="warning">{t.seller.needsDecision}</Badge>}
                        {l.open_requests > 0 && <Badge tone="warning">{l.open_requests} {t.nav.requests}</Badge>}
                      </div>
                    </td>
                    <td className="num px-3 py-3 text-right font-semibold">
                      {formatMoney(l.sale_type === "AUCTION" ? (l.current_price ?? l.starting_price) : l.fixed_price, locale)}
                    </td>
                    <td className="num px-3 py-3 text-right">{l.sale_type === "AUCTION" ? l.bid_count : "—"}</td>
                    <td className="num px-3 py-3 text-right">{formatNumber(l.view_count, locale)}</td>
                    <td className="num px-3 py-3 text-[13px] text-ink-600">{l.ends_at && l.auction_status === "ACTIVE" ? formatDateTime(l.ends_at, locale) : "—"}</td>
                    <td className="px-5 py-3 text-right">
                      <div className="flex justify-end gap-2">
                        <ButtonLink href={`/seller/listings/${l.id}/edit`} size="sm" variant="ghost">{t.common.edit}</ButtonLink>
                        <ButtonLink href={`/seller/listings/${l.id}`} size="sm" variant="secondary">{t.seller.manage}</ButtonLink>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </Container>
  );
}
