import { getI18n } from "@/lib/i18n";
import { WifiOff } from "lucide-react";
import { ButtonLink, Container } from "@/components/ui";

export default async function OfflinePage() {
  const { t } = await getI18n();
  return (
    <Container className="flex min-h-[60dvh] max-w-lg flex-col items-center justify-center py-16 text-center">
      <WifiOff className="size-10 text-ink-400" />
      <h1 className="mt-4 text-2xl font-bold">{t.offline.title}</h1>
      <p className="mt-2 text-ink-600">{t.offline.text}</p>
      <ButtonLink href="/" className="mt-6">{t.offline.retry}</ButtonLink>
    </Container>
  );
}
