/**
 * Exact money handling. Postgres stores numeric(12,2); in TypeScript we only ever
 * do arithmetic on integer cents. Never use floating point for prices.
 */
export type Cents = number;

const MONEY_RE = /^\d{1,10}(\.\d{1,2})?$/;

/** Parses "45000", "45000.5", "45000.50" (DB strings or form input) into integer cents. */
export function toCents(value: string | number | null | undefined): Cents | null {
  if (value === null || value === undefined || value === "") return null;
  const str = typeof value === "number" ? value.toFixed(2) : value.trim();
  if (!MONEY_RE.test(str)) return null;
  const [whole, frac = ""] = str.split(".");
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"));
}

/** Integer cents → numeric string for Postgres ("45000.00"). */
export function centsToDb(cents: Cents): string {
  if (!Number.isSafeInteger(cents) || cents < 0) throw new Error(`Invalid cents value: ${cents}`);
  const whole = Math.floor(cents / 100);
  const frac = String(cents % 100).padStart(2, "0");
  return `${whole}.${frac}`;
}

/**
 * Accepts user-entered amounts in either German ("49.000,50") or English ("49,000.50")
 * notation and returns integer cents, or null when the input is not a valid amount.
 */
export function parseUserAmount(input: string): Cents | null {
  let s = input.replace(/[€\s ]/g, "");
  if (!s) return null;
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma > -1 && lastDot > -1) {
    // Whichever separator comes last is the decimal separator.
    if (lastComma > lastDot) s = s.replace(/\./g, "").replace(",", ".");
    else s = s.replace(/,/g, "");
  } else if (lastComma > -1) {
    // "49,5" or "49,50" → decimal; "49,000" → thousands.
    s = /,\d{1,2}$/.test(s) ? s.replace(",", ".") : s.replace(/,/g, "");
  } else if (lastDot > -1 && /\.\d{3}($|\.)/.test(s) && !/\.\d{1,2}$/.test(s)) {
    // "49.000" (German thousands) → 49000
    s = s.replace(/\./g, "");
  }
  return toCents(s);
}

export function formatCents(cents: Cents, locale: string, opts: { decimals?: boolean } = {}): string {
  const decimals = opts.decimals ?? cents % 100 !== 0;
  return new Intl.NumberFormat(locale === "de" ? "de-DE" : "en-IE", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: decimals ? 2 : 0,
    maximumFractionDigits: decimals ? 2 : 0,
  }).format(cents / 100);
}

export function formatMoney(value: string | number | null | undefined, locale: string): string {
  const cents = toCents(value ?? null);
  return cents === null ? "—" : formatCents(cents, locale);
}
