import { describe, expect, it } from "vitest";
import { sniffMime } from "@/lib/services/file-types";
import { berlinLocalToUtc, utcToBerlinLocalInput } from "@/lib/time";
import { parseFilters, toPrefixTsQuery, filtersToQuery } from "@/lib/services/search";
import { checkSaleInput } from "@/lib/services/listings";
import { normalizeVatId } from "@/lib/services/vies";
import { listingBasicsSchema, registerSchema } from "@/lib/validation";
import { en } from "@/lib/i18n/en";
import { de } from "@/lib/i18n/de";
import { fmt } from "@/lib/i18n/format";

describe("upload validation (magic bytes)", () => {
  const pad = (bytes: number[]) => new Uint8Array([...bytes, ...new Array(16).fill(0)]);
  it("detects real file types", () => {
    expect(sniffMime(pad([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffMime(pad([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(sniffMime(new TextEncoder().encode("%PDF-1.4 xxxxxxxxxxxx"))).toBe("application/pdf");
    expect(sniffMime(new TextEncoder().encode("RIFF1234WEBPVP8 "))).toBe("image/webp");
  });
  it("rejects disguised files (e.g. HTML or SVG renamed to .jpg)", () => {
    expect(sniffMime(new TextEncoder().encode("<html><script>alert(1)</script>"))).toBeNull();
    expect(sniffMime(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg">'))).toBeNull();
    expect(sniffMime(new Uint8Array([1, 2, 3]))).toBeNull();
  });
});

describe("Europe/Berlin time handling", () => {
  it("converts local input to UTC across DST", () => {
    expect(berlinLocalToUtc("2026-07-01T10:00")!.toISOString()).toBe("2026-07-01T08:00:00.000Z"); // CEST +2
    expect(berlinLocalToUtc("2026-12-01T10:00")!.toISOString()).toBe("2026-12-01T09:00:00.000Z"); // CET +1
    expect(berlinLocalToUtc("garbage")).toBeNull();
  });
  it("round-trips", () => {
    expect(utcToBerlinLocalInput(new Date("2026-12-01T09:00:00Z"))).toBe("2026-12-01T10:00");
  });
});

describe("search input handling", () => {
  it("builds a safe prefix tsquery (no operators can be injected)", () => {
    expect(toPrefixTsQuery("Liebherr R 936")).toBe("liebherr:* & r:* & 936:*");
    expect(toPrefixTsQuery("a' | b & !c:*")).toBe("a:* & b:* & c:*");
    expect(toPrefixTsQuery("   ")).toBeNull();
  });
  it("validates URL filters and ignores garbage", () => {
    const { filters, sort, page } = parseFilters({ yearMin: "2015", priceMax: "80.000", condition: "HACKED", saleType: "AUCTION", sort: "drop table", page: "-3" });
    expect(filters.yearMin).toBe(2015);
    expect(filters.priceMax).toBe(80000);
    expect(filters.condition).toBeUndefined();
    expect(filters.saleType).toBe("AUCTION");
    expect(sort).toBe("newest");
    expect(page).toBe(1);
  });
  it("round-trips filters through the query string", () => {
    const q = filtersToQuery({ category: "rollers", verifiedOnly: true, hoursMax: 5000 });
    expect(parseFilters(Object.fromEntries(new URLSearchParams(q))).filters).toMatchObject({ category: "rollers", verifiedOnly: true, hoursMax: 5000 });
  });
});

describe("listing sale settings", () => {
  it("accepts a valid auction", () => {
    const r = checkSaleInput({ saleType: "AUCTION", startingPrice: "45.000", minIncrement: "1000", reservePrice: "95000", buyNowPrice: "139000", durationDays: 7, vatTreatment: "NET_PLUS_VAT" });
    expect(r.ok && r.settings).toMatchObject({ startingPrice: "45000.00", reservePrice: "95000.00", buyNowPrice: "139000.00" });
  });
  it("rejects a reserve below the start and a Buy Now that is too low", () => {
    expect(checkSaleInput({ saleType: "AUCTION", startingPrice: "45000", minIncrement: "1000", reservePrice: "40000", durationDays: 7, vatTreatment: "NET_PLUS_VAT" })).toEqual({ ok: false, code: "RESERVE_BELOW_START" });
    expect(checkSaleInput({ saleType: "AUCTION", startingPrice: "45000", minIncrement: "1000", reservePrice: "95000", buyNowPrice: "90000", durationDays: 7, vatTreatment: "NET_PLUS_VAT" })).toEqual({ ok: false, code: "BUY_NOW_TOO_LOW" });
  });
  it("rejects a start in the past", () => {
    expect(checkSaleInput({ saleType: "AUCTION", startingPrice: "45000", minIncrement: "1000", startsAt: "2020-01-01T10:00", durationDays: 7, vatTreatment: "NET_PLUS_VAT" })).toEqual({ ok: false, code: "START_IN_PAST" });
  });
  it("validates fixed prices", () => {
    expect(checkSaleInput({ saleType: "FIXED_PRICE", fixedPrice: "78.000", priceNegotiable: false, vatTreatment: "NET_PLUS_VAT" })).toMatchObject({ ok: true, fixed: "78000.00" });
    expect(checkSaleInput({ saleType: "FIXED_PRICE", fixedPrice: "abc", priceNegotiable: false, vatTreatment: "NET_PLUS_VAT" }).ok).toBe(false);
  });
});

describe("form validation", () => {
  it("normalises EU VAT IDs", () => {
    expect(normalizeVatId("de 123 456 789")).toEqual({ country: "DE", number: "123456789" });
    expect(normalizeVatId("GR123456789")).toEqual({ country: "EL", number: "123456789" });
    expect(normalizeVatId("US123")).toBeNull();
  });
  it("requires business registration fields and accepted terms", () => {
    const ok = registerSchema.safeParse({
      role: "BUYER", fullName: "Max Muster", email: "max@firma.de", password: "a-long-password", legalName: "Firma GmbH", street: "Weg 1",
      postalCode: "80331", city: "München", country: "DE", businessEmail: "info@firma.de", contactPerson: "Max Muster", acceptTerms: "on",
    });
    expect(ok.success).toBe(true);
    const bad = registerSchema.safeParse({ role: "ADMIN", email: "nope", password: "short" });
    expect(bad.success).toBe(false);
  });
  it("rejects listing years in the far future and negative hours", () => {
    const r = listingBasicsSchema.safeParse({ title: "Liebherr R 936 test", categoryId: "00000000-0000-4000-8000-000000000000", manufacturer: "Liebherr", model: "R 936", year: "2099", operatingHours: "-5", locationCity: "Berlin", country: "DE", condition: "GOOD" });
    expect(r.success).toBe(false);
  });
});

describe("i18n", () => {
  const keys = (o: unknown, prefix = ""): string[] =>
    o && typeof o === "object" ? Object.entries(o).flatMap(([k, v]) => (Array.isArray(v) ? [`${prefix}${k}[${v.length}]`] : keys(v, `${prefix}${k}.`))) : [prefix];
  it("German has exactly the same keys as English", () => expect(keys(de).sort()).toEqual(keys(en).sort()));
  it("interpolates placeholders", () => expect(fmt(en.auction.bidPlaced, { amount: "€50,000" })).toBe("Your bid of €50,000 was confirmed by the server."));
  it("chooses singular or plural forms", () => {
    expect(fmt(en.market.bids, { count: 1 })).toBe("1 bid");
    expect(fmt(en.market.bids, { count: 2 })).toBe("2 bids");
    expect(fmt(en.market.bids, { count: 0 })).toBe("0 bids");
    expect(fmt(de.market.bids, { count: 1 })).toBe("1 Gebot");
    expect(fmt(de.market.bids, { count: 5 })).toBe("5 Gebote");
  });
});
