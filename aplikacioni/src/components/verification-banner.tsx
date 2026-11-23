import type { Dict } from "@/lib/i18n";
import { Alert, ButtonLink } from "./ui";

/** Reminds unverified companies that trading requires an approved verification. */
export function VerificationBanner({ status, t }: { status: string; t: Dict }) {
  if (status === "VERIFIED") return null;
  const tone = status === "REJECTED" || status === "SUSPENDED" ? "danger" : "warning";
  return (
    <Alert
      tone={tone}
      className="mb-6"
      title={t.status.verification[status as keyof typeof t.status.verification]}
      action={status !== "SUSPENDED" ? <ButtonLink href="/verification" size="sm">{t.seller.verifyNow}</ButtonLink> : undefined}
    >
      {status === "PENDING_REVIEW" ? t.verification.pendingText : status === "SUSPENDED" ? t.verification.suspendedText : t.common.errorNotVerified}
    </Alert>
  );
}
