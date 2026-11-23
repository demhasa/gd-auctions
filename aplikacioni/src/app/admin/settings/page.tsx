import { getI18n } from "@/lib/i18n";
import { getSettings } from "@/lib/services/settings";
import { saveSettingsAction } from "@/lib/actions/admin";
import { ActionForm, SubmitButton } from "@/components/client/forms";
import { Alert, Card, Checkbox, Field, Input } from "@/components/ui";

export default async function AdminSettings() {
  const { t } = await getI18n();
  const s = await getSettings();
  return (
    <Card className="max-w-2xl p-6">
      <ActionForm action={saveSettingsAction} className="space-y-6">
        <Alert tone="info">{t.admin.settingsNote}</Alert>
        <fieldset className="space-y-4">
          <legend className="mb-2 font-semibold text-ink-950">{t.admin.antiSnipe}</legend>
          <Checkbox name="antiSnipeEnabled" defaultChecked={s.antiSnipeEnabled} label={t.admin.antiSnipe} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t.admin.antiSnipeWindow} name="antiSnipeWindowSec"><Input name="antiSnipeWindowSec" type="number" min={0} max={3600} defaultValue={s.antiSnipeWindowSec} /></Field>
            <Field label={t.admin.antiSnipeExtension} name="antiSnipeExtensionSec"><Input name="antiSnipeExtensionSec" type="number" min={0} max={3600} defaultValue={s.antiSnipeExtensionSec} /></Field>
          </div>
        </fieldset>
        <fieldset className="space-y-3">
          <legend className="mb-2 font-semibold text-ink-950">{t.nav.marketplace}</legend>
          <Checkbox name="publicCatalog" defaultChecked={s.publicCatalog} label={t.admin.publicCatalog} />
          <Checkbox name="allowUnverifiedBrowse" defaultChecked={s.allowUnverifiedBrowse} label={t.admin.allowUnverified} />
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t.admin.maxImages} name="maxImagesPerListing"><Input name="maxImagesPerListing" type="number" min={1} max={50} defaultValue={s.maxImagesPerListing} /></Field>
          <Field label={t.admin.bidRate} name="bidRateLimitPerMinute"><Input name="bidRateLimitPerMinute" type="number" min={1} max={120} defaultValue={s.bidRateLimitPerMinute} /></Field>
          <Field label={t.admin.endingSoon} name="endingSoonMinutes"><Input name="endingSoonMinutes" type="number" min={5} max={1440} defaultValue={s.endingSoonMinutes} /></Field>
        </div>
        <SubmitButton pendingText={t.common.saving}>{t.common.save}</SubmitButton>
      </ActionForm>
    </Card>
  );
}
