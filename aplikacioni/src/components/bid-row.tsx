import Image from "next/image";
import Link from "next/link";
import type { Dict } from "@/lib/i18n";
import type { BuyerBidRow } from "@/lib/services/dashboards";
import { formatMoney } from "@/lib/money";
import { formatDateTime } from "@/lib/time";
import { Countdown } from "./client/countdown";
import { Badge } from "./ui";

export function BidRow({ row, t, locale }: { row: BuyerBidRow; t: Dict; locale: "en" | "de" }) {
  const live = row.status === "ACTIVE";
  const tone = live ? (row.leading ? "success" : "warning") : row.leading && row.outcome !== "NO_BIDS" ? "success" : "neutral";
  const label = live
    ? row.leading
      ? t.buyer.leading
      : t.buyer.outbid
    : row.leading
      ? row.seller_decision
        ? t.status.decision[row.seller_decision as keyof typeof t.status.decision]
        : t.status.outcome[(row.outcome ?? "NO_BIDS") as keyof typeof t.status.outcome]
      : t.market.ended;
  return (
    <Link href={`/machines/${row.machinery_id}`} className="flex items-center gap-4 py-3.5 transition hover:bg-ink-50/70 sm:px-2">
      <div className="relative aspect-[4/3] w-20 shrink-0 overflow-hidden rounded-lg bg-ink-100 sm:w-24">
        {row.image_url && <Image src={row.image_url} alt="" fill sizes="96px" className="object-cover" />}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[14.5px] font-semibold text-ink-950">{row.title}</p>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-ink-500">
          <Badge tone={tone}>{label}</Badge>
          {live ? (
            <span>
              {t.market.endsIn} <Countdown to={row.ends_at} endedLabel={t.market.ended} className="font-medium text-ink-800" compact />
            </span>
          ) : (
            <span>{formatDateTime(row.ends_at, locale)}</span>
          )}
        </div>
      </div>
      <div className="shrink-0 text-right">
        <p className="text-[11.5px] text-ink-500">{t.auction.currentBid}</p>
        <p className="num font-display text-[17px] font-bold text-ink-950">{formatMoney(row.current_price, locale)}</p>
        <p className="num text-[11.5px] text-ink-500">
          {t.buyer.yourMaxBid}: {formatMoney(row.my_max, locale)}
        </p>
      </div>
    </Link>
  );
}
