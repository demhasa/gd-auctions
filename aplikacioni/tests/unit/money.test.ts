import { describe, expect, it } from "vitest";
import { centsToDb, formatCents, parseUserAmount, toCents } from "@/lib/money";

describe("money: exact cents arithmetic", () => {
  it("parses database numeric strings into integer cents", () => {
    expect(toCents("45000.00")).toBe(4_500_000);
    expect(toCents("49000.5")).toBe(4_900_050);
    expect(toCents("0.01")).toBe(1);
    expect(toCents(null)).toBeNull();
    expect(toCents("12.345")).toBeNull();
    expect(toCents("-5")).toBeNull();
  });

  it("never loses precision on values that break floating point", () => {
    // 0.1 + 0.2 !== 0.3 in floating point; in cents it is exact.
    expect(toCents("0.10")! + toCents("0.20")!).toBe(toCents("0.30"));
  });

  it("converts cents back to a numeric string for Postgres", () => {
    expect(centsToDb(4_900_000)).toBe("49000.00");
    expect(centsToDb(5)).toBe("0.05");
    expect(() => centsToDb(-1)).toThrow();
    expect(() => centsToDb(1.5)).toThrow();
  });

  it("accepts German and English user input", () => {
    expect(parseUserAmount("49.000")).toBe(4_900_000);
    expect(parseUserAmount("49.000,50")).toBe(4_900_050);
    expect(parseUserAmount("49,000.50")).toBe(4_900_050);
    expect(parseUserAmount("49000")).toBe(4_900_000);
    expect(parseUserAmount("€ 50 000")).toBe(5_000_000);
    expect(parseUserAmount("49,5")).toBe(4_950);
    expect(parseUserAmount("abc")).toBeNull();
    expect(parseUserAmount("")).toBeNull();
  });

  it("formats EUR for both locales", () => {
    expect(formatCents(4_900_000, "de").replace(/\s/g, " ")).toBe("49.000 €");
    expect(formatCents(4_900_000, "en")).toBe("€49,000");
    expect(formatCents(4_900_050, "en")).toBe("€49,000.50");
  });
});
