import type { Metadata } from "next";
import { Heart } from "lucide-react";
import { desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { favorites } from "@/lib/db/schema";
import { requireUserPage } from "@/lib/auth/guards";
import { getI18n } from "@/lib/i18n";
import { machineCardsByIds } from "@/lib/services/search";
import { toggleFavorite } from "@/lib/actions/buyer";
import { MachineCard } from "@/components/machine-card";
import { ActionButton } from "@/components/client/forms";
import { CompareBar } from "@/components/client/compare";
import { ButtonLink, Container, EmptyState, PageHeader } from "@/components/ui";
import { BuyerNav } from "../nav";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.buyer.favorites };
}

export default async function FavoritesPage() {
  const s = await requireUserPage("/buyer/favorites");
  const { t, locale } = await getI18n();
  const rows = await db.select({ id: favorites.machineryId }).from(favorites).where(eq(favorites.userId, s.user.id)).orderBy(desc(favorites.createdAt));
  const cards = await machineCardsByIds(rows.map((r) => r.id));
  return (
    <Container className="py-8 sm:py-10">
      <PageHeader eyebrow={s.company?.legalName} title={t.buyer.favorites} />
      {s.company?.role === "BUYER" && <BuyerNav t={t} active="/buyer/favorites" />}
      {cards.length === 0 ? (
        <EmptyState icon={Heart} title={t.buyer.noFavorites} action={<ButtonLink href="/marketplace">{t.landing.ctaBrowse}</ButtonLink>} />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {cards.map((c) => (
            <div key={c.id} className="space-y-2">
              <MachineCard card={c} t={t} locale={locale} favorite />
              <ActionButton action={toggleFavorite} fields={{ id: c.id }} variant="ghost" size="sm">
                <Heart className="size-3.5" /> {t.common.remove}
              </ActionButton>
            </div>
          ))}
        </div>
      )}
      <CompareBar />
    </Container>
  );
}
