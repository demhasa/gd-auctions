import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { de } from "./de";
import { en, type Dict } from "./en";

export type Locale = "en" | "de";
export const LOCALES: Locale[] = ["en", "de"];
export const DEFAULT_LOCALE: Locale = "en";
export const LOCALE_COOKIE = "gda_locale";

const dictionaries: Record<Locale, Dict> = { en, de };

export function getDictionary(locale: Locale): Dict {
  return dictionaries[locale] ?? en;
}

export const getLocale = cache(async (): Promise<Locale> => {
  const value = (await cookies()).get(LOCALE_COOKIE)?.value;
  return value === "de" || value === "en" ? value : DEFAULT_LOCALE;
});

export const getI18n = cache(async () => {
  const locale = await getLocale();
  return { locale, t: getDictionary(locale) };
});

export { fmt } from "./format";
export type { Dict };
