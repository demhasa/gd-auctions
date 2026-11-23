import Image from "next/image";
import Link from "next/link";
import { Clock, Gauge, Heart, MapPin } from "lucide-react";
import type { Dict } from "@/lib/i18n";
import { fmt } from "@/lib/i18n/format";
import { formatMoney } from "@/lib/money";
import { formatNumber } from "@/lib/time";
import type { MachineCard as Card } from "@/lib/services/search";
import { Countdown } from "./client/countdown";
import { CompareToggle } from "./client/compare";
import { Badge, ConditionBadge, InspectionBadge, VerifiedBadge, cn } from "./ui";

export function phaseOf(card: Pick<Card, "auctionId" | "startsAt" | "endsAt">, now = Date.now()) {
  if (!card.auctionId || !card.endsAt) return null;
  const start = new Date(card.startsAt!).getTime();
  const end = new Date(card.endsAt).getTime();
  if (end <= now) return "CLOSED" as const;
  if (start > now) return "UPCOMING" as const;
  return end - now < 24 * 60 * 60_000 ? ("ENDING" as const) : ("LIVE" as const);
}

export function MachineCard({
  card,
  t,
  locale,
  layout = "grid",
  favorite,
  priority,
}: {
  card: Card;
  t: Dict;
  locale: "en" | "de";
  layout?: "grid" | "list";
  favorite?: boolean;
  priority?: boolean;
}) {
  const isAuction = card.saleType === "AUCTION" && !!card.auctionId;
  const phase = phaseOf(card);
  const price = isAuction ? (card.currentPrice ?? card.startingPrice) : card.fixedPrice;
  const priceLabel = isAuction ? (card.currentPrice ? t.market.currentBid : t.market.startingPrice) : t.market.fixedPrice;
  const usage =
    card.mileageKm !== null
      ? `${formatNumber(card.mileageKm, locale)} km`
      : card.operatingHours !== null
        ? `${formatNumber(card.operatingHours, locale)} ${t.common.hours}`
        : "—";
  const category = locale === "de" ? card.categoryDe : card.categoryEn;
  const unavailable = card.status === "SOLD" || card.status === "RESERVED" || card.status === "WITHDRAWN";

  return (
    <article
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-[var(--radius-card)] border border-ink-150 bg-white shadow-[var(--shadow-card)] transition duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)]",
        layout === "list" && "sm:flex-row",
      )}
    >
      <Link href={`/machines/${card.id}`} className="absolute inset-0 z-10" aria-label={card.title} />
      <div className={cn("relative aspect-[4/3] overflow-hidden bg-ink-100", layout === "list" && "sm:aspect-auto sm:w-72 sm:shrink-0")}>
        {card.imageUrl && (
          <Image
            src={card.imageUrl}
            alt={card.title}
            fill
            priority={priority}
            sizes={layout === "list" ? "(min-width: 640px) 288px, 100vw" : "(min-width: 1280px) 25vw, (min-width: 768px) 33vw, 100vw"}
            className={cn("object-cover transition duration-500 group-hover:scale-[1.03]", unavailable && "grayscale-[60%]")}
          />
        )}
        <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3">
          <div className="flex flex-wrap gap-1.5">
            {unavailable ? (
              <Badge tone="dark">{t.status.listing[card.status as keyof typeof t.status.listing]}</Badge>
            ) : isAuction ? (
              <Badge tone="dark" className="shadow-sm">
                {(phase === "LIVE" || phase === "ENDING") && (
                  <span className="size-1.5 animate-[pulse-dot_1.6s_ease-in-out_infinite] rounded-full bg-brand" />
                )}
                {phase ? t.status.auction[phase] : t.saleTypes.AUCTION}
              </Badge>
            ) : (
              <Badge tone="brand" className="shadow-sm">
                {t.saleTypes.FIXED_PRICE}
              </Badge>
            )}
          </div>
          {favorite && (
            <span className="grid size-8 place-items-center rounded-full bg-white/90 text-danger shadow-sm" title={t.machine.favorited}>
              <Heart className="size-4 fill-current" />
            </span>
          )}
        </div>
        {isAuction && card.endsAt && phase && phase !== "CLOSED" && !unavailable && (
          <div className="absolute inset-x-0 bottom-0 flex items-center gap-1.5 bg-gradient-to-t from-ink-950/85 to-transparent px-3 pt-8 pb-2.5 text-[12.5px] font-medium text-white">
            <Clock className="size-3.5 text-brand" aria-hidden />
            <span className="text-ink-200">{phase === "UPCOMING" ? t.market.startsIn : t.market.endsIn}</span>
            <Countdown to={phase === "UPCOMING" ? card.startsAt! : card.endsAt} endedLabel={t.market.ended} className="font-semibold" compact />
          </div>
        )}
      </div>
      <div className={cn("flex flex-1 flex-col p-4", layout === "list" && "sm:p-5")}>
        <div className="flex items-center justify-between gap-2 text-[11.5px] font-semibold tracking-wide text-ink-500 uppercase">
          <span className="truncate">{category}</span>
          <span className="num shrink-0">{card.year}</span>
        </div>
        <h3 className="mt-1.5 line-clamp-2 min-h-[2.6em] font-display text-[16.5px] leading-snug font-bold text-ink-950">{card.title}</h3>
        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-ink-500">
          <span className="inline-flex items-center gap-1">
            <Gauge className="size-3.5" aria-hidden />
            <span className="num">{usage}</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <MapPin className="size-3.5" aria-hidden />
            {card.locationCity}
          </span>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <ConditionBadge condition={card.condition} label={t.conditions[card.condition as keyof typeof t.conditions]} />
          {card.inspectionSource && (
            <InspectionBadge
              label={card.inspectionSource === "INDEPENDENT" && card.inspectionConfirmed ? t.inspection.sourceIndependent : t.trust.inspection}
              independent={card.inspectionSource === "INDEPENDENT" && card.inspectionConfirmed}
            />
          )}
        </div>
        <div className="mt-auto flex items-end justify-between gap-3 border-t border-ink-100 pt-3.5">
          <div className="min-w-0 pt-1">
            <div className="text-[11.5px] text-ink-500">{priceLabel}</div>
            <div className="num font-display text-[21px] leading-tight font-bold text-ink-950">{formatMoney(price, locale)}</div>
            <div className="mt-0.5 text-[11.5px] text-ink-400">
              {isAuction ? (card.bidCount ? fmt(t.market.bids, { count: card.bidCount }) : t.market.noBids) : t.common.exclVat}
            </div>
          </div>
          <div className="relative z-20 flex flex-col items-end gap-2">
            {card.sellerVerified && <VerifiedBadge label={t.trust.verified} compact />}
            <CompareToggle id={card.id} />
          </div>
        </div>
      </div>
    </article>
  );
}
