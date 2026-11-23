import type { Metadata } from "next";
import { MessageSquare } from "lucide-react";
import { requireCompanyPage } from "@/lib/auth/guards";
import { getI18n } from "@/lib/i18n";
import { listConversations } from "@/lib/services/messaging";
import { Card, Container, EmptyState, PageHeader } from "@/components/ui";
import { ConversationList } from "./layout-list";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.messages.title };
}

export default async function MessagesPage() {
  const s = await requireCompanyPage(undefined, "/messages");
  const { t, locale } = await getI18n();
  const items = await listConversations(s.company.id);
  return (
    <Container className="py-8 sm:py-10">
      <PageHeader title={t.messages.title} subtitle={t.messages.subtitle} />
      {items.length === 0 ? (
        <EmptyState icon={MessageSquare} title={t.messages.empty} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
          <Card className="overflow-hidden">
            <ConversationList items={items} companyId={s.company.id} t={t} locale={locale} />
          </Card>
          <div className="hidden lg:block">
            <EmptyState icon={MessageSquare} title={t.messages.selectConversation} className="h-full" />
          </div>
        </div>
      )}
    </Container>
  );
}
