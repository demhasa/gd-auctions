import type { Metadata } from "next";
import { requireCompanyPage } from "@/lib/auth/guards";
import { getI18n } from "@/lib/i18n";
import { createListingAction } from "@/lib/actions/seller";
import { ActionForm, SubmitButton } from "@/components/client/forms";
import { VerificationBanner } from "@/components/verification-banner";
import { Card, Container, PageHeader } from "@/components/ui";
import { ListingBasicsFields } from "../../shared";
import { Steps } from "../steps";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.listingForm.createTitle };
}

export default async function NewListingPage() {
  const s = await requireCompanyPage("SELLER", "/seller/listings/new");
  const { t, locale } = await getI18n();
  return (
    <Container className="max-w-4xl py-8 sm:py-10">
      <PageHeader eyebrow={s.company.legalName} title={t.listingForm.createTitle} />
      {s.company.verificationStatus !== "VERIFIED" && (
        <VerificationBanner status={s.company.verificationStatus} t={t} />
      )}
      <Steps t={t} current="basics" />
      <Card className="p-5 sm:p-7">
        <ActionForm action={createListingAction}>
          <ListingBasicsFields t={t} locale={locale} />
          <div className="mt-6 flex justify-end">
            <SubmitButton size="lg" pendingText={t.common.saving}>
              {t.listingForm.createDraft}
            </SubmitButton>
          </div>
        </ActionForm>
      </Card>
    </Container>
  );
}
