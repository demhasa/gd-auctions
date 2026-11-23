/** All timestamps are stored in UTC and displayed in the Europe/Berlin time zone. */
export const TIME_ZONE = "Europe/Berlin";

const localeTag = (locale: string) => (locale === "de" ? "de-DE" : "en-GB");

export function formatDateTime(value: Date | string | null | undefined, locale: string): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat(localeTag(locale), {
    timeZone: TIME_ZONE,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export function formatDate(value: Date | string | null | undefined, locale: string): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat(localeTag(locale), { timeZone: TIME_ZONE, dateStyle: "medium" }).format(
    new Date(value),
  );
}

export function formatTimeWithSeconds(value: Date | string, locale: string): string {
  return new Intl.DateTimeFormat(localeTag(locale), {
    timeZone: TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(new Date(value));
}

export function formatNumber(value: number | string | null | undefined, locale: string, maxFraction = 0): string {
  if (value === null || value === undefined || value === "") return "—";
  return new Intl.NumberFormat(localeTag(locale), { maximumFractionDigits: maxFraction }).format(Number(value));
}

/** Converts a `datetime-local` input value interpreted in Europe/Berlin into a UTC Date. */
export function berlinLocalToUtc(local: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local);
  if (!m) return null;
  const [, y, mo, d, h, mi] = m.map(Number) as unknown as number[];
  // Start with the naive UTC guess, then correct by Berlin's offset at that instant.
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  const offset = berlinOffsetMinutes(new Date(guess));
  const result = new Date(guess - offset * 60_000);
  // Re-check (DST transitions).
  const offset2 = berlinOffsetMinutes(result);
  return offset2 === offset ? result : new Date(guess - offset2 * 60_000);
}

export function utcToBerlinLocalInput(value: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(value);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  const hour = get("hour") === "24" ? "00" : get("hour");
  return `${get("year")}-${get("month")}-${get("day")}T${hour}:${get("minute")}`;
}

function berlinOffsetMinutes(at: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE,
    timeZoneName: "longOffset",
  }).formatToParts(at);
  const tz = parts.find((p) => p.type === "timeZoneName")?.value ?? "GMT+00:00";
  const m = /GMT([+-])(\d{2}):?(\d{2})?/.exec(tz);
  if (!m) return 0;
  const sign = m[1] === "-" ? -1 : 1;
  return sign * (Number(m[2]) * 60 + Number(m[3] ?? 0));
}
