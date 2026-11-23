import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { ExternalLink } from "lucide-react";
import { db } from "@/lib/db";
import { companies, companyMembers, users } from "@/lib/db/schema";
import { requireCompanyPage } from "@/lib/auth/guards";
import { getI18n } from "@/lib/i18n";
import { updateCompanyProfileAction } from "@/lib/actions/account";
import { COUNTRY_CODES } from "@/lib/validation";
import { ActionForm, SubmitButton } from "@/components/client/forms";
import { Alert, Badge, ButtonLink, Card, CardHeader, CompanyAvatar, Container, Field, Input, PageHeader, Select, Textarea } from "@/components/ui";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.company.title };
}

export default async function CompanyPage() {
  const s = await requireCompanyPage(undefined, "/company");
  const { t } = await getI18n();
  const [[c], members] = await Promise.all([
    db.select().from(companies).where(eq(companies.id, s.company.id)),
    db
      .select({ name: users.fullName, email: users.email, role: companyMembers.memberRole })
      .from(companyMembers)
      .innerJoin(users, eq(users.id, companyMembers.userId))
      .where(eq(companyMembers.companyId, s.company.id)),
  ]);
  const legalEditable = !["VERIFIED", "PENDING_REVIEW", "SUSPENDED"].includes(c.verificationStatus);
  return (
    <Container className="max-w-5xl py-8 sm:py-10">
      <PageHeader
        title={t.company.title}
        actions={<ButtonLink href={`/companies/${c.slug}`} variant="secondary"><ExternalLink className="size-4" />{t.company.publicProfile}</ButtonLink>}
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card>
          <CardHeader title={t.company.editTitle} />
          <ActionForm action={updateCompanyProfileAction} className="space-y-5 p-5">
            <input type="hidden" name="legal" value={legalEditable ? "1" : "0"} />
            {!legalEditable && <Alert tone="info">{t.company.lockedWhileVerified}</Alert>}
            <fieldset disabled={!legalEditable} className="grid gap-4 sm:grid-cols-2 disabled:opacity-70">
              <Field label={t.auth.legalName} name="legalName" className="sm:col-span-2"><Input name="legalName" defaultValue={c.legalName} /></Field>
              <Field label={t.auth.street} name="street" className="sm:col-span-2"><Input name="street" defaultValue={c.street} /></Field>
              <Field label={t.auth.postalCode} name="postalCode"><Input name="postalCode" defaultValue={c.postalCode} /></Field>
              <Field label={t.auth.city} name="city"><Input name="city" defaultValue={c.city} /></Field>
              <Field label={t.auth.country} name="country">
                <Select name="country" defaultValue={c.country}>{COUNTRY_CODES.map((x) => <option key={x}>{x}</option>)}</Select>
              </Field>
              <Field label={t.auth.vatId} name="vatId"><Input name="vatId" defaultValue={c.vatId ?? ""} /></Field>
              <Field label={t.auth.registerCourt} name="registerCourt"><Input name="registerCourt" defaultValue={c.registerCourt ?? ""} /></Field>
              <Field label={t.auth.registerNumber} name="registerNumber"><Input name="registerNumber" defaultValue={c.registerNumber ?? ""} /></Field>
              <Field label={t.auth.businessEmail} name="businessEmail" className="sm:col-span-2"><Input name="businessEmail" type="email" defaultValue={c.businessEmail} /></Field>
            </fieldset>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t.auth.contactPerson} name="contactPerson"><Input name="contactPerson" defaultValue={c.contactPerson} required /></Field>
              <Field label={t.auth.phone} name="phone"><Input name="phone" defaultValue={c.phone ?? ""} /></Field>
              <Field label={t.auth.website} name="website" className="sm:col-span-2"><Input name="website" defaultValue={c.website ?? ""} /></Field>
              <Field label={t.company.description} name="description" className="sm:col-span-2"><Textarea name="description" defaultValue={c.description ?? ""} maxLength={3000} /></Field>
              <Field label={t.company.contactVisibility} name="contactVisibility" className="sm:col-span-2">
                <Select name="contactVisibility" defaultValue={c.contactVisibility}>
                  {Object.entries(t.company.visibility).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </Select>
              </Field>
            </div>
            <SubmitButton pendingText={t.common.saving}>{t.common.save}</SubmitButton>
          </ActionForm>
        </Card>
        <div className="space-y-5">
          <Card className="p-5">
            <div className="flex items-center gap-3">
              <CompanyAvatar name={c.legalName} logoUrl={c.logoUrl} size={48} />
              <div className="min-w-0">
                <p className="truncate font-semibold">{c.legalName}</p>
                <p className="text-[13px] text-ink-500">{c.role === "SELLER" ? t.auth.roleSeller : t.auth.roleBuyer}</p>
              </div>
            </div>
            <div className="mt-4">
              <Badge tone={c.verificationStatus === "VERIFIED" ? "success" : "warning"}>{t.status.verification[c.verificationStatus as keyof typeof t.status.verification]}</Badge>
            </div>
            <ButtonLink href="/verification" variant="secondary" size="sm" className="mt-4">{t.nav.verification}</ButtonLink>
          </Card>
          <Card>
            <CardHeader title={t.company.members} />
            <ul className="divide-y divide-ink-100">
              {members.map((m) => (
                <li key={m.email} className="px-5 py-3 text-sm">
                  <p className="font-medium text-ink-950">{m.name}</p>
                  <p className="text-[12.5px] text-ink-500">{m.email} · {m.role}</p>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </Container>
  );
}
