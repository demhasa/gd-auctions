import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/auth/guards";
import { getI18n } from "@/lib/i18n";
import { Container } from "@/components/ui";
import { AdminNav } from "./nav";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.admin.title, robots: { index: false } };
}

/** Every /admin route is guarded here AND in each action (requireAdmin) — defence in depth. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdminPage();
  const { t } = await getI18n();
  return (
    <Container className="py-8 sm:py-10">
      <div className="mb-2 flex items-center gap-2">
        <span className="hazard h-2 w-8 rounded-full" />
        <span className="eyebrow">GD Auctions · {t.admin.title}</span>
      </div>
      <AdminNav />
      {children}
    </Container>
  );
}
