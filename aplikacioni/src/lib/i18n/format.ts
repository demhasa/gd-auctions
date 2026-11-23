/** Replaces {placeholders} in dictionary strings. */
export function fmt(template: string, params: Record<string, string | number | null | undefined> = {}): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => {
    const v = params[key];
    return v === null || v === undefined ? "" : String(v);
  });
}
