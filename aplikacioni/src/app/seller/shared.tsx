import { asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { machineryCategories, CONDITIONS, type machinery } from "@/lib/db/schema";
import type { Dict } from "@/lib/i18n";
import { COUNTRY_CODES } from "@/lib/validation";
import { SubNav } from "@/components/sub-nav";
import { Field, Input, Select, Textarea } from "@/components/ui";

export function SellerNav({ t, active, counts = {} }: { t: Dict; active: string; counts?: Record<string, number> }) {
  return (
    <SubNav
      active={active}
      items={[
        { href: "/seller", label: t.nav.dashboard },
        { href: "/seller/listings", label: t.nav.listings },
        { href: "/seller/requests", label: t.nav.requests, count: counts.requests },
        { href: "/seller/sales", label: t.seller.salesHistory },
        { href: "/messages", label: t.nav.messages },
      ]}
    />
  );
}

export async function activeCategories() {
  return db.select().from(machineryCategories).where(eq(machineryCategories.isActive, true)).orderBy(asc(machineryCategories.sortOrder));
}

type M = typeof machinery.$inferSelect;

/** Listing basics fields shared by "create" and "edit". */
export async function ListingBasicsFields({ t, locale, m, locked }: { t: Dict; locale: "en" | "de"; m?: M; locked?: boolean }) {
  const cats = await activeCategories();
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={t.listingForm.title} name="title" help={t.listingForm.titleHelp} className="sm:col-span-2">
        <Input name="title" required minLength={8} maxLength={140} defaultValue={m?.title} disabled={locked} />
      </Field>
      <Field label={t.listingForm.category} name="categoryId">
        <Select name="categoryId" required defaultValue={m?.categoryId} disabled={locked}>
          {cats.map((c) => (
            <option key={c.id} value={c.id}>
              {locale === "de" ? c.nameDe : c.nameEn}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t.listingForm.manufacturer} name="manufacturer">
        <Input name="manufacturer" required list="manufacturers" defaultValue={m?.manufacturer} disabled={locked} />
        <datalist id="manufacturers">
          {["Liebherr", "Caterpillar", "Komatsu", "Volvo", "Hitachi", "Takeuchi", "Kubota", "JCB", "Wacker Neuson", "Kramer", "Mercedes-Benz", "MAN", "DAF", "Scania", "Iveco", "Bomag", "Hamm", "Wirtgen", "Vögele", "Dynapac"].map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
      </Field>
      <Field label={t.listingForm.model} name="model">
        <Input name="model" required defaultValue={m?.model} disabled={locked} />
      </Field>
      <Field label={t.listingForm.year} name="year">
        <Input name="year" inputMode="numeric" required defaultValue={m?.year} disabled={locked} />
      </Field>
      <Field label={t.listingForm.hours} name="operatingHours" optional={t.common.optional}>
        <Input name="operatingHours" inputMode="numeric" defaultValue={m?.operatingHours ?? ""} disabled={locked} />
      </Field>
      <Field label={t.listingForm.mileage} name="mileageKm" optional={t.common.optional}>
        <Input name="mileageKm" inputMode="numeric" defaultValue={m?.mileageKm ?? ""} disabled={locked} />
      </Field>
      <Field label={t.listingForm.serial} name="serialNumber" help={t.listingForm.serialHelp} optional={t.common.optional}>
        <Input name="serialNumber" defaultValue={m?.serialNumber ?? ""} disabled={locked} />
      </Field>
      <Field label={t.listingForm.city} name="locationCity">
        <Input name="locationCity" required defaultValue={m?.locationCity} disabled={locked} />
      </Field>
      <Field label={t.listingForm.postalCode} name="locationPostalCode" optional={t.common.optional}>
        <Input name="locationPostalCode" defaultValue={m?.locationPostalCode ?? ""} disabled={locked} />
      </Field>
      <Field label={t.listingForm.country} name="country">
        <Select name="country" defaultValue={m?.country ?? "DE"} disabled={locked}>
          {COUNTRY_CODES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t.listingForm.condition} name="condition" className="sm:col-span-2">
        <div className="grid gap-2 sm:grid-cols-5">
          {CONDITIONS.map((c) => (
            <label key={c} className="flex cursor-pointer flex-col rounded-lg border border-ink-200 bg-white p-3 text-[13px] has-[:checked]:border-ink-950 has-[:checked]:ring-2 has-[:checked]:ring-brand/60">
              <span className="flex items-center gap-2 font-semibold text-ink-950">
                <input type="radio" name="condition" value={c} defaultChecked={(m?.condition ?? "GOOD") === c} disabled={locked} className="accent-ink-950" />
                {t.conditions[c]}
              </span>
              <span className="mt-1 text-[12px] leading-snug text-ink-500">{t.conditionHelp[c]}</span>
            </label>
          ))}
        </div>
      </Field>
      <Field label={t.listingForm.conditionNotes} name="conditionNotes" help={t.listingForm.conditionNotesHelp} className="sm:col-span-2">
        <Textarea name="conditionNotes" maxLength={3000} defaultValue={m?.conditionNotes ?? ""} />
      </Field>
      <Field label={t.listingForm.description} name="description" help={t.listingForm.descriptionHelp} className="sm:col-span-2">
        <Textarea name="description" maxLength={8000} defaultValue={m?.description ?? ""} className="min-h-40" />
      </Field>
      {locked && m && (
        <>
          {/* Disabled inputs are not submitted: keep the locked values in hidden fields. */}
          {(["title", "categoryId", "manufacturer", "model", "year", "operatingHours", "mileageKm", "serialNumber", "locationCity", "locationPostalCode", "country", "condition"] as const).map((k) => (
            <input key={k} type="hidden" name={k} value={String(m[k] ?? "")} />
          ))}
        </>
      )}
    </div>
  );
}
