import { describe, expect, it } from "vitest";
import {
  auctionPhase,
  bidderLabels,
  computeExtension,
  determineOutcome,
  isUnusuallyHigh,
  minimumNextBid,
  validateBid,
  type BidContext,
} from "@/lib/auctions/rules";

const NOW = Date.UTC(2026, 10, 23, 12, 0, 0);
const base = (patch: Partial<BidContext> = {}, auction: Partial<BidContext["auction"]> = {}): BidContext => ({
  auction: {
    status: "ACTIVE",
    startsAtMs: NOW - 3_600_000,
    endsAtMs: NOW + 86_400_000,
    startingCents: 4_500_000,
    currentCents: 4_900_000,
    incrementCents: 100_000,
    sellerCompanyId: "seller",
    leadingCompanyId: "other-buyer",
    ...auction,
  },
  listingStatus: "ACTIVE",
  bidder: { companyId: "buyer", role: "BUYER", verificationStatus: "VERIFIED", userStatus: "ACTIVE" },
  amountCents: 5_000_000,
  nowMs: NOW,
  confirmedHigh: false,
  ...patch,
});

describe("minimum bid", () => {
  it("is the starting price for the first bid", () => expect(minimumNextBid(4_500_000, null, 100_000)).toBe(4_500_000));
  it("is current + increment afterwards", () => expect(minimumNextBid(4_500_000, 4_900_000, 100_000)).toBe(5_000_000));
});

describe("validateBid", () => {
  it("accepts a valid bid (Liebherr R 936 example: €49,000 → €50,000)", () => expect(validateBid(base())).toBeNull());
  it("rejects bids below the minimum increment", () =>
    expect(validateBid(base({ amountCents: 4_950_000 }))).toEqual({ code: "TOO_LOW", minimum: 5_000_000 }));
  it("prevents self-bidding even if the seller company had a buyer role", () =>
    expect(validateBid(base({ bidder: { companyId: "seller", role: "BUYER", verificationStatus: "VERIFIED", userStatus: "ACTIVE" } }))?.code).toBe("SELF_BID"));
  it("rejects seller accounts", () =>
    expect(validateBid(base({ bidder: { companyId: "x", role: "SELLER", verificationStatus: "VERIFIED", userStatus: "ACTIVE" } }))?.code).toBe("NOT_BUYER"));
  it("rejects unverified companies", () =>
    expect(validateBid(base({ bidder: { companyId: "x", role: "BUYER", verificationStatus: "PENDING_REVIEW", userStatus: "ACTIVE" } }))?.code).toBe("NOT_VERIFIED"));
  it("rejects suspended users and companies", () => {
    expect(validateBid(base({ bidder: { companyId: "x", role: "BUYER", verificationStatus: "VERIFIED", userStatus: "SUSPENDED" } }))?.code).toBe("SUSPENDED");
    expect(validateBid(base({ bidder: { companyId: "x", role: "BUYER", verificationStatus: "SUSPENDED", userStatus: "ACTIVE" } }))?.code).toBe("SUSPENDED");
  });
  it("rejects bids after closing (by time or by status)", () => {
    expect(validateBid(base({}, { endsAtMs: NOW - 1 }))?.code).toBe("CLOSED");
    expect(validateBid(base({}, { endsAtMs: NOW }))?.code).toBe("CLOSED");
    expect(validateBid(base({}, { status: "CLOSED" }))?.code).toBe("CLOSED");
    expect(validateBid(base({}, { status: "CANCELLED" }))?.code).toBe("CLOSED");
  });
  it("rejects bids before the start", () => expect(validateBid(base({}, { startsAtMs: NOW + 1000 }))?.code).toBe("NOT_STARTED"));
  it("rejects bids on unavailable listings", () => expect(validateBid(base({ listingStatus: "RESERVED" }))?.code).toBe("LISTING_UNAVAILABLE"));
  it("rejects invalid amounts (null, zero, cents, absurd)", () => {
    expect(validateBid(base({ amountCents: null }))?.code).toBe("INVALID_AMOUNT");
    expect(validateBid(base({ amountCents: 0 }))?.code).toBe("INVALID_AMOUNT");
    expect(validateBid(base({ amountCents: 5_000_050 }))?.code).toBe("INVALID_AMOUNT");
    expect(validateBid(base({ amountCents: 9_000_000_000_00 }))?.code).toBe("INVALID_AMOUNT");
  });
  it("does not let the leader outbid itself", () => expect(validateBid(base({}, { leadingCompanyId: "buyer" }))?.code).toBe("ALREADY_LEADING"));
  it("asks for confirmation of unusually high bids, then accepts", () => {
    expect(validateBid(base({ amountCents: 9_000_000 }))?.code).toBe("CONFIRM_HIGH_BID");
    expect(validateBid(base({ amountCents: 9_000_000, confirmedHigh: true }))).toBeNull();
  });
  it("flags only clearly high bids", () => {
    expect(isUnusuallyHigh(5_100_000, 5_000_000)).toBe(false);
    expect(isUnusuallyHigh(7_600_000, 5_000_000)).toBe(true);
    expect(isUnusuallyHigh(1_600_00, 1_000_00)).toBe(false); // small absolute difference
  });
});

describe("anti-sniping", () => {
  const end = NOW + 60_000; // one minute left
  it("extends a bid inside the window to now + extension", () => expect(computeExtension(NOW, end, true, 120, 120)).toBe(NOW + 120_000));
  it("does not extend outside the window", () => expect(computeExtension(NOW, NOW + 10 * 60_000, true, 120, 120)).toBeNull());
  it("does not extend when disabled", () => expect(computeExtension(NOW, end, false, 120, 120)).toBeNull());
  it("never shortens an auction", () => expect(computeExtension(NOW, end, true, 120, 30)).toBeNull());
  it("does nothing after the end", () => expect(computeExtension(NOW, NOW - 1, true, 120, 120)).toBeNull());
});

describe("auction outcome", () => {
  it("no bids", () => expect(determineOutcome(0, null, 9_500_000)).toBe("NO_BIDS"));
  it("reserve met", () => expect(determineOutcome(3, 9_500_000, 9_500_000)).toBe("RESERVE_MET"));
  it("no reserve counts as met", () => expect(determineOutcome(1, 100, null)).toBe("RESERVE_MET"));
  it("reserve not met is never auto-sold", () => expect(determineOutcome(3, 4_900_000, 9_500_000)).toBe("RESERVE_NOT_MET"));
});

describe("phase and labels", () => {
  it("computes the phase", () => {
    expect(auctionPhase("ACTIVE", NOW + 1, NOW + 10, NOW)).toBe("UPCOMING");
    expect(auctionPhase("ACTIVE", NOW - 1, NOW + 2 * 3_600_000, NOW)).toBe("LIVE");
    expect(auctionPhase("ACTIVE", NOW - 1, NOW + 30 * 60_000, NOW)).toBe("ENDING");
    expect(auctionPhase("ACTIVE", NOW - 10, NOW - 1, NOW)).toBe("CLOSED");
    expect(auctionPhase("CANCELLED", NOW - 10, NOW + 10, NOW)).toBe("CANCELLED");
  });
  it("labels bidders anonymously and stably by first bid", () => {
    const labels = bidderLabels([{ companyId: "a" }, { companyId: "b" }, { companyId: "a" }, { companyId: "c" }]);
    expect([...labels.entries()]).toEqual([["a", 1], ["b", 2], ["c", 3]]);
  });
});
