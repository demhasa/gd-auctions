"use client";

import Link from "next/link";
import { useState } from "react";
import { Building2, Search } from "lucide-react";
import type { ActionState } from "@/lib/actions/types";
import { useI18n } from "@/lib/i18n/client";
import { ActionForm, SubmitButton } from "@/components/client/forms";
import { Field, Input, Select, cn } from "@/components/ui";

export function RegisterForm({
  action,
  countries,
}: {
  action: (s: ActionState, f: FormData) => Promise<ActionState>;
  countries: string[];
}) {
  const { t } = useI18n();
  const [role, setRole] = useState<"SELLER" | "BUYER">("BUYER");
  return (
    <ActionForm action={action} className="mt-8">
      {(state) => {
        const err = (k: string) => state?.fieldErrors?.[k];
        return (
          <div className="space-y-8">
            <fieldset>
              <legend className="mb-3 text-[15px] font-bold text-ink-950">{t.auth.stepRole}</legend>
              <input type="hidden" name="role" value={role} />
              <div className="grid gap-3 sm:grid-cols-2">
                {(
                  [
                    ["BUYER", t.auth.roleBuyer, t.auth.roleBuyerHelp, Search],
                    ["SELLER", t.auth.roleSeller, t.auth.roleSellerHelp, Building2],
                  ] as const
                ).map(([value, label, help, Icon]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={role === value}
                    onClick={() => setRole(value)}
                    className={cn(
                      "rounded-xl border-2 p-4 text-left transition",
                      role === value ? "border-ink-950 bg-white shadow-[var(--shadow-card)]" : "border-ink-150 bg-white/60 hover:border-ink-300",
                    )}
                  >
                    <Icon className={cn("size-5", role === value ? "text-ink-950" : "text-ink-400")} />
                    <p className="mt-2 font-semibold text-ink-950">{label}</p>
                    <p className="mt-0.5 text-[13px] text-ink-500">{help}</p>
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset className="grid gap-4 sm:grid-cols-2">
              <legend className="mb-3 text-[15px] font-bold text-ink-950">{t.auth.stepAccount}</legend>
              <Field label={t.auth.fullName} name="fullName" error={err("fullName")}>
                <Input name="fullName" autoComplete="name" required aria-invalid={!!err("fullName")} />
              </Field>
              <Field label={t.auth.phone} name="phone" optional={t.common.optional}>
                <Input name="phone" type="tel" autoComplete="tel" />
              </Field>
              <Field label={t.auth.email} name="email" error={err("email")}>
                <Input name="email" type="email" autoComplete="email" required aria-invalid={!!err("email")} />
              </Field>
              <Field label={t.auth.password} name="password" help={t.auth.passwordHelp} error={err("password")}>
                <Input name="password" type="password" autoComplete="new-password" minLength={10} required aria-invalid={!!err("password")} />
              </Field>
            </fieldset>

            <fieldset className="grid gap-4 sm:grid-cols-2">
              <legend className="mb-3 text-[15px] font-bold text-ink-950">{t.auth.stepCompany}</legend>
              <Field label={t.auth.legalName} name="legalName" error={err("legalName")} className="sm:col-span-2">
                <Input name="legalName" autoComplete="organization" required aria-invalid={!!err("legalName")} />
              </Field>
              <Field label={t.auth.street} name="street" error={err("street")} className="sm:col-span-2">
                <Input name="street" autoComplete="street-address" required aria-invalid={!!err("street")} />
              </Field>
              <Field label={t.auth.postalCode} name="postalCode" error={err("postalCode")}>
                <Input name="postalCode" autoComplete="postal-code" required aria-invalid={!!err("postalCode")} />
              </Field>
              <Field label={t.auth.city} name="city" error={err("city")}>
                <Input name="city" autoComplete="address-level2" required aria-invalid={!!err("city")} />
              </Field>
              <Field label={t.auth.country} name="country">
                <Select name="country" defaultValue="DE">
                  {countries.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t.auth.vatId} name="vatId" help={t.auth.vatHelp} error={err("vatId")} optional={t.common.optional}>
                <Input name="vatId" placeholder="DE123456789" aria-invalid={!!err("vatId")} />
              </Field>
              <Field label={t.auth.registerCourt} name="registerCourt" optional={t.common.optional}>
                <Input name="registerCourt" placeholder="Amtsgericht München" />
              </Field>
              <Field label={t.auth.registerNumber} name="registerNumber" optional={t.common.optional}>
                <Input name="registerNumber" placeholder="HRB 123456" />
              </Field>
              <Field label={t.auth.businessEmail} name="businessEmail" error={err("businessEmail")}>
                <Input name="businessEmail" type="email" required aria-invalid={!!err("businessEmail")} />
              </Field>
              <Field label={t.auth.contactPerson} name="contactPerson" error={err("contactPerson")}>
                <Input name="contactPerson" required aria-invalid={!!err("contactPerson")} />
              </Field>
              <Field label={t.auth.website} name="website" optional={t.common.optional} error={err("website")} className="sm:col-span-2">
                <Input name="website" placeholder="www.example.de" aria-invalid={!!err("website")} />
              </Field>
            </fieldset>

            <label className="flex items-start gap-3 text-sm text-ink-700">
              <input type="checkbox" name="acceptTerms" required className="mt-0.5 size-4 accent-ink-950" />
              <span>
                {t.auth.acceptTerms}{" "}
                <Link href="/legal/terms" className="link" target="_blank">
                  {t.legal.terms}
                </Link>{" "}
                ·{" "}
                <Link href="/legal/auction-rules" className="link" target="_blank">
                  {t.legal.auctionRules}
                </Link>{" "}
                ·{" "}
                <Link href="/legal/privacy" className="link" target="_blank">
                  {t.legal.privacy}
                </Link>
              </span>
            </label>
            {err("acceptTerms") && <p className="text-[13px] text-danger">{err("acceptTerms")}</p>}
            <SubmitButton size="lg" variant="brand" className="w-full" pendingText={t.auth.registering}>
              {t.auth.registerButton}
            </SubmitButton>
          </div>
        );
      }}
    </ActionForm>
  );
}
