/**
 * Replaces {placeholders} in dictionary strings.
 * Plural forms: `{count|bid|bids}` picks the first word when count is exactly 1, otherwise the second
 * (enough for German and English, which both have one singular and one plural form).
 */
export function fmt(template: string, params: Record<string, string | number | null | undefined> = {}): string {
  return template.replace(/\{(\w+)(?:\|([^|{}]*)\|([^|{}]*))?\}/g, (_, key: string, one?: string, other?: string) => {
    const v = params[key];
    if (one !== undefined && other !== undefined) return Number(v) === 1 ? one : other;
    return v === null || v === undefined ? "" : String(v);
  });
}
