/**
 * Pure auction rules — no database, no I/O. The transactional engine calls these with
 * values read under a row lock, and the unit tests exercise them directly.
 * All amounts are integer cents; all times are epoch milliseconds (UTC).
 */
import type { Cents } from "@/lib/money";

export type BidErrorCode =
  | "NOT_FOUND"
  | "NOT_STARTED"
  | "CLOSED"
  | "NOT_VERIFIED"
  | "NOT_BUYER"
  | "SELF_BID"
  | "TOO_LOW"
  | "INVALID_AMOUNT"
  | "ALREADY_LEADING"
  | "RATE_LIMITED"
  | "LISTING_UNAVAILABLE"
  | "CONFIRM_HIGH_BID"
  | "BUY_NOW_UNAVAILABLE"
  | "SUSPENDED"
  | "UNAUTHENTICATED";

export type AuctionPhase = "UPCOMING" | "LIVE" | "ENDING" | "CLOSED" | "CANCELLED";

/** Largest single bid we accept (sanity limit, € 50 million). */
export const MAX_BID_CENTS = 50_000_000_00;

export function minimumNextBid(startingCents: Cents, currentCents: Cents | null, incrementCents: Cents): Cents {
  return currentCents === null ? startingCents : currentCents + incrementCents;
}

/** A bid more than 50 % above the minimum (and at least € 5,000 above it) must be confirmed explicitly. */
export function isUnusuallyHigh(amount: Cents, minimum: Cents): boolean {
  return amount > minimum * 1.5 && amount - minimum >= 5_000_00;
}

/**
 * Anti-sniping: a bid inside the final `windowSec` seconds moves the end to
 * `now + extensionSec` (never earlier than the current end). Returns the new end or null.
 */
export function computeExtension(
  nowMs: number,
  endsAtMs: number,
  enabled: boolean,
  windowSec: number,
  extensionSec: number,
): number | null {
  if (!enabled || windowSec <= 0 || extensionSec <= 0) return null;
  const remaining = endsAtMs - nowMs;
  if (remaining <= 0 || remaining > windowSec * 1000) return null;
  const candidate = nowMs + extensionSec * 1000;
  return candidate > endsAtMs ? candidate : null;
}

export type AuctionOutcome = "RESERVE_MET" | "RESERVE_NOT_MET" | "NO_BIDS";

export function determineOutcome(bidCount: number, currentCents: Cents | null, reserveCents: Cents | null): AuctionOutcome {
  if (bidCount === 0 || currentCents === null) return "NO_BIDS";
  if (reserveCents === null || currentCents >= reserveCents) return "RESERVE_MET";
  return "RESERVE_NOT_MET";
}

export function auctionPhase(
  status: string,
  startsAtMs: number,
  endsAtMs: number,
  nowMs: number,
  endingSoonMinutes = 60,
): AuctionPhase {
  if (status === "CANCELLED") return "CANCELLED";
  if (status === "CLOSED" || endsAtMs <= nowMs) return "CLOSED";
  if (startsAtMs > nowMs) return "UPCOMING";
  if (endsAtMs - nowMs <= endingSoonMinutes * 60_000) return "ENDING";
  return "LIVE";
}

export type BidContext = {
  auction: {
    status: string;
    startsAtMs: number;
    endsAtMs: number;
    startingCents: Cents;
    currentCents: Cents | null;
    incrementCents: Cents;
    sellerCompanyId: string;
    leadingCompanyId: string | null;
  };
  listingStatus: string;
  bidder: { companyId: string; role: string; verificationStatus: string; userStatus: string };
  amountCents: Cents | null;
  nowMs: number;
  confirmedHigh: boolean;
};

/** Validates a bid against the locked auction state. Returns null when the bid is acceptable. */
export function validateBid(ctx: BidContext): { code: BidErrorCode; minimum?: Cents } | null {
  const { auction, bidder } = ctx;
  if (bidder.userStatus !== "ACTIVE" || bidder.verificationStatus === "SUSPENDED") return { code: "SUSPENDED" };
  if (bidder.companyId === auction.sellerCompanyId) return { code: "SELF_BID" };
  if (bidder.role !== "BUYER") return { code: "NOT_BUYER" };
  if (bidder.verificationStatus !== "VERIFIED") return { code: "NOT_VERIFIED" };
  if (ctx.listingStatus !== "ACTIVE") return { code: "LISTING_UNAVAILABLE" };
  if (auction.status !== "ACTIVE" || auction.endsAtMs <= ctx.nowMs) return { code: "CLOSED" };
  if (auction.startsAtMs > ctx.nowMs) return { code: "NOT_STARTED" };
  const minimum = minimumNextBid(auction.startingCents, auction.currentCents, auction.incrementCents);
  if (ctx.amountCents === null || ctx.amountCents <= 0 || ctx.amountCents > MAX_BID_CENTS) {
    return { code: "INVALID_AMOUNT", minimum };
  }
  if (ctx.amountCents % 100 !== 0) return { code: "INVALID_AMOUNT", minimum }; // whole euros only
  if (auction.leadingCompanyId === bidder.companyId) return { code: "ALREADY_LEADING" };
  if (ctx.amountCents < minimum) return { code: "TOO_LOW", minimum };
  if (!ctx.confirmedHigh && isUnusuallyHigh(ctx.amountCents, minimum)) return { code: "CONFIRM_HIGH_BID", minimum };
  return null;
}

/** Anonymous, stable bidder labels: the first company to bid is "Bidder 1", and so on. */
export function bidderLabels(bidsOldestFirst: { companyId: string }[]): Map<string, number> {
  const labels = new Map<string, number>();
  for (const b of bidsOldestFirst) if (!labels.has(b.companyId)) labels.set(b.companyId, labels.size + 1);
  return labels;
}
