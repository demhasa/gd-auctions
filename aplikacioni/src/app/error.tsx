"use client";

import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { Button, Container } from "@/components/ui";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { t } = useI18n();
  useEffect(() => console.error(error), [error]);
  return (
    <Container className="flex min-h-[60dvh] max-w-lg flex-col items-center justify-center py-16 text-center">
      <AlertTriangle className="size-10 text-warning" />
      <h1 className="mt-4 text-xl font-bold">{t.common.errorGeneric}</h1>
      {error.digest && <p className="mt-1 font-mono text-xs text-ink-400">{error.digest}</p>}
      <Button className="mt-6" onClick={reset}>{t.offline.retry}</Button>
    </Container>
  );
}
