import { asc, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { machineryCategories, type AttributeDefinition } from "@/lib/db/schema";
import { getI18n } from "@/lib/i18n";
import { CATEGORY_DEFINITIONS } from "@/lib/categories";
import { addCategoryAction, toggleCategoryAction } from "@/lib/actions/admin";
import { ActionButton, ActionForm, SubmitButton } from "@/components/client/forms";
import { Badge, Card, CardHeader, Field, Input, Select } from "@/components/ui";

export default async function AdminCategories() {
  const { t, locale } = await getI18n();
  const [cats, counts] = await Promise.all([
    db.select().from(machineryCategories).orderBy(asc(machineryCategories.sortOrder)),
    db.execute<{ category_id: string; n: number }>(sql`select category_id, count(*)::int as n from machinery group by category_id`).then((r) => r.rows),
  ]);
  const count = new Map(counts.map((c) => [c.category_id, c.n]));
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <Card className="divide-y divide-ink-100">
        {cats.map((c) => (
          <div key={c.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-ink-950">{c.nameEn} / {c.nameDe}</p>
              <p className="text-[12.5px] text-ink-500">
                {c.slug} · {c.usageUnit} · {(c.attributeSchema as AttributeDefinition[]).map((a) => (locale === "de" ? a.labelDe : a.labelEn)).join(", ")}
              </p>
            </div>
            <Badge>{count.get(c.id) ?? 0} {t.admin.listings}</Badge>
            <Badge tone={c.isActive ? "success" : "neutral"}>{c.isActive ? t.status.listing.ACTIVE : "—"}</Badge>
            <ActionButton action={toggleCategoryAction} fields={{ id: c.id }}>{c.isActive ? t.common.remove : t.common.apply}</ActionButton>
          </div>
        ))}
      </Card>
      <Card className="self-start">
        <CardHeader title={t.admin.addCategory} />
        <ActionForm action={addCategoryAction} resetOnSuccess className="space-y-4 p-5">
          <Field label={`${t.admin.categoryName} (EN)`} name="nameEn"><Input name="nameEn" required /></Field>
          <Field label={`${t.admin.categoryName} (DE)`} name="nameDe"><Input name="nameDe" required /></Field>
          <Field label="Usage" name="usageUnit">
            <Select name="usageUnit"><option value="HOURS">{t.machine.hours}</option><option value="KILOMETERS">{t.machine.mileage}</option></Select>
          </Field>
          <Field label={t.machine.specifications} name="template">
            <Select name="template" defaultValue="other">
              {CATEGORY_DEFINITIONS.map((c) => <option key={c.slug} value={c.slug}>{locale === "de" ? c.nameDe : c.nameEn}</option>)}
            </Select>
          </Field>
          <SubmitButton>{t.admin.addCategory}</SubmitButton>
        </ActionForm>
      </Card>
    </div>
  );
}
