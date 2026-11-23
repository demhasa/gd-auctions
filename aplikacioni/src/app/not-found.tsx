import { SearchX } from "lucide-react";
import { getI18n } from "@/lib/i18n";
import { ButtonLink, Container } from "@/components/ui";

export default async function NotFound() {
  const { t } = await getI18n();
  return (
    <Container className="flex min-h-[60dvh] max-w-lg flex-col items-center justify-center py-16 text-center">
      <p className="num font-display text-[64px] font-extrabold text-ink-200">404</p>
      <SearchX className="size-8 text-ink-400" />
      <h1 className="mt-3 text-xl font-bold">{t.machine.notFound}</h1>
      <ButtonLink href="/marketplace" className="mt-6">{t.market.title}</ButtonLink>
    </Container>
  );
}
