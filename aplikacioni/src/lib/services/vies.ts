import "server-only";

/**
 * EU VIES VAT number lookup (European Commission REST API).
 * A valid VAT ID only proves the number is registered — it is NOT proof that the
 * applicant is that business. Results are advisory input for the manual admin review.
 */
export type ViesResult =
  | { checked: true; valid: boolean; name: string | null; address: string | null }
  | { checked: false; error: string };

const EU = new Set(["AT","BE","BG","CY","CZ","DE","DK","EE","EL","ES","FI","FR","HR","HU","IE","IT","LT","LU","LV","MT","NL","PL","PT","RO","SE","SI","SK","XI"]);

export function normalizeVatId(vat: string): { country: string; number: string } | null {
  const v = vat.toUpperCase().replace(/[\s.\-]/g, "");
  const m = /^([A-Z]{2})([A-Z0-9]{2,13})$/.exec(v);
  if (!m) return null;
  const country = m[1] === "GR" ? "EL" : m[1];
  return EU.has(country) ? { country, number: m[2] } : null;
}

export async function checkVies(vat: string): Promise<ViesResult> {
  const parsed = normalizeVatId(vat);
  if (!parsed) return { checked: false, error: "NOT_AN_EU_VAT_ID" };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(
      `https://ec.europa.eu/taxation_customs/vies/rest-api/ms/${parsed.country}/vat/${encodeURIComponent(parsed.number)}`,
      { signal: controller.signal, headers: { Accept: "application/json" }, cache: "no-store" },
    );
    if (!res.ok) return { checked: false, error: `HTTP_${res.status}` };
    const body = (await res.json()) as { isValid?: boolean; name?: string; address?: string; userError?: string };
    if (typeof body.isValid !== "boolean") return { checked: false, error: body.userError ?? "UNKNOWN_RESPONSE" };
    const clean = (s?: string) => (s && s.trim() && s.trim() !== "---" ? s.trim() : null);
    return { checked: true, valid: body.isValid, name: clean(body.name), address: clean(body.address) };
  } catch (error) {
    return { checked: false, error: error instanceof Error && error.name === "AbortError" ? "TIMEOUT" : "UNREACHABLE" };
  } finally {
    clearTimeout(timer);
  }
}
