import { z } from "zod";
import { CONDITIONS, CONTACT_VISIBILITY, DOCUMENT_TYPES, DOCUMENT_VISIBILITY, INSPECTION_RATINGS, INSPECTION_SECTIONS } from "@/lib/db/schema";

/** Server-side validation for every form. Never trust what the browser sends. */

const trimmed = (max: number) => z.string().trim().max(max);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : null));
const intField = (min: number, max: number) =>
  z
    .string()
    .trim()
    .transform((v) => v.replace(/[.\s]/g, ""))
    .pipe(z.string().regex(/^\d+$/))
    .transform(Number)
    .pipe(z.number().int().min(min).max(max));
const optionalInt = (min: number, max: number) =>
  z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v.replace(/[.\s]/g, "") : ""))
    .pipe(z.union([z.literal(""), z.string().regex(/^\d+$/)]))
    .transform((v) => (v === "" ? null : Number(v)))
    .pipe(z.number().int().min(min).max(max).nullable());

export const COUNTRY_CODES = ["DE", "AT", "CH", "NL", "BE", "LU", "FR", "PL", "CZ", "DK", "IT"] as const;

export const listingBasicsSchema = z.object({
  title: trimmed(140).min(8),
  categoryId: z.uuid(),
  manufacturer: trimmed(60).min(2),
  model: trimmed(80).min(1),
  year: intField(1950, new Date().getFullYear() + 1),
  operatingHours: optionalInt(0, 500_000),
  mileageKm: optionalInt(0, 5_000_000),
  serialNumber: optionalText(60),
  locationCity: trimmed(80).min(2),
  locationPostalCode: optionalText(10),
  country: z.enum(COUNTRY_CODES),
  condition: z.enum(CONDITIONS),
  conditionNotes: optionalText(3000),
  description: trimmed(8000).default(""),
});
export type ListingBasics = z.infer<typeof listingBasicsSchema>;

export const auctionSettingsSchema = z.object({
  saleType: z.literal("AUCTION"),
  startingPrice: trimmed(20).min(1),
  reservePrice: trimmed(20).optional(),
  minIncrement: trimmed(20).min(1),
  buyNowPrice: trimmed(20).optional(),
  startsAt: trimmed(20).optional(),
  durationDays: z.coerce.number().int().min(1).max(30),
  vatTreatment: z.enum(["NET_PLUS_VAT", "MARGIN_SCHEME"]),
});

export const fixedSettingsSchema = z.object({
  saleType: z.literal("FIXED_PRICE"),
  fixedPrice: trimmed(20).min(1),
  priceNegotiable: z
    .string()
    .optional()
    .transform((v) => v === "on" || v === "1"),
  vatTreatment: z.enum(["NET_PLUS_VAT", "MARGIN_SCHEME"]),
});

export const saleSettingsSchema = z.discriminatedUnion("saleType", [auctionSettingsSchema, fixedSettingsSchema]);

export const documentMetaSchema = z.object({
  title: trimmed(120).min(2),
  docType: z.enum(DOCUMENT_TYPES),
  visibility: z.enum(DOCUMENT_VISIBILITY),
});

export const inspectionSchema = z
  .object({
    source: z.enum(["SELLER", "INDEPENDENT"]),
    inspectorName: optionalText(120),
    inspectorOrganization: optionalText(160),
    inspectorQualification: optionalText(200),
    inspectionDate: z.iso.date(),
    overallRating: z.enum(INSPECTION_RATINGS),
    summary: trimmed(4000).default(""),
    hoursVerified: z
      .enum(["yes", "no", "unknown"])
      .default("unknown")
      .transform((v) => (v === "yes" ? true : v === "no" ? false : null)),
    items: z.array(
      z.object({
        section: z.enum(INSPECTION_SECTIONS),
        rating: z.enum(INSPECTION_RATINGS),
        notes: optionalText(1500),
      }),
    ),
  })
  .refine((v) => v.source === "SELLER" || (v.inspectorName && v.inspectorOrganization), {
    message: "INSPECTOR_REQUIRED",
    path: ["inspectorName"],
  })
  .refine((v) => new Date(v.inspectionDate).getTime() <= Date.now() + 86_400_000, {
    message: "DATE_IN_FUTURE",
    path: ["inspectionDate"],
  });

const vatRegex = /^[A-Z]{2}[A-Z0-9 ]{2,14}$/i;
const optionalUrl = z
  .string()
  .trim()
  .max(200)
  .optional()
  .transform((v) => (v ? (/^https?:\/\//i.test(v) ? v : `https://${v}`) : null))
  .pipe(z.url({ protocol: /^https?$/ }).nullable());

export const companySchema = z.object({
  legalName: trimmed(160).min(3),
  street: trimmed(120).min(3),
  postalCode: trimmed(10).min(4),
  city: trimmed(80).min(2),
  country: z.enum(COUNTRY_CODES),
  vatId: z
    .string()
    .trim()
    .max(20)
    .optional()
    .transform((v) => (v ? v.toUpperCase().replace(/\s/g, "") : null))
    .refine((v) => v === null || vatRegex.test(v), "INVALID_VAT"),
  registerCourt: optionalText(80),
  registerNumber: optionalText(40),
  website: optionalUrl,
  businessEmail: z.email().max(160),
  phone: optionalText(40),
  contactPerson: trimmed(120).min(3),
});

export const registerSchema = companySchema.extend({
  role: z.enum(["SELLER", "BUYER"]),
  fullName: trimmed(120).min(3),
  email: z.email().max(160),
  password: z.string().min(10).max(200),
  acceptTerms: z.literal("on"),
});

export const companyProfileSchema = z.object({
  description: optionalText(3000),
  website: optionalUrl,
  phone: optionalText(40),
  contactPerson: trimmed(120).min(3),
  contactVisibility: z.enum(CONTACT_VISIBILITY),
});

export const messageSchema = z.object({ body: trimmed(4000).min(1) });

export type FieldErrors = Record<string, string>;

export function zodErrors(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

export function formObject(form: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of form.entries()) if (typeof v === "string") out[k] = v;
  return out;
}
