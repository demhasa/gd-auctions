import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { ArrowLeft, Lock, Mail, Phone, ShieldCheck, UserRound } from "lucide-react";
import { requireCompanyPage } from "@/lib/auth/guards";
import { getI18n } from "@/lib/i18n";
import { fmt } from "@/lib/i18n/format";
import { formatMoney } from "@/lib/money";
import { formatDateTime } from "@/lib/time";
import { getConversation, listConversations, markConversationRead } from "@/lib/services/messaging";
import { sendMessageAction, shareContactAction } from "@/lib/actions/account";
import { ActionButton, ActionForm, SubmitButton } from "@/components/client/forms";
import { Badge, Card, CompanyAvatar, Container, Textarea, cn } from "@/components/ui";
import { ConversationList } from "../layout-list";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.messages.title };
}

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireCompanyPage(undefined, `/messages/${id}`);
  const { t, locale } = await getI18n();
  const [conv, items] = await Promise.all([getConversation(id, s.company.id), listConversations(s.company.id)]);
  if (!conv) notFound();
  after(() => markConversationRead(id, s.company.id));
  const other = conv.iAmSeller ? conv.buyer : conv.seller;

  const systemText = (body: string) => {
    if (body === "CONTACT_SHARED") return t.messages.contactShared;
    const m = /^RESERVED:(\w+):([\d.]+)$/.exec(body);
    if (m) return `${t.purchase.reservedForYou} · ${formatMoney(m[2], locale)} — ${t.manage.transactionHelp}`;
    return body;
  };

  return (
    <Container className="py-6 sm:py-8">
      <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
        <Card className="hidden max-h-[calc(100dvh-8rem)] overflow-y-auto lg:block">
          <ConversationList items={items} companyId={s.company.id} activeId={id} t={t} locale={locale} />
        </Card>
        <Card className="flex min-h-[70dvh] flex-col overflow-hidden">
          <div className="flex items-center gap-3 border-b border-ink-100 px-4 py-3">
            <Link href="/messages" className="grid size-9 place-items-center rounded-lg hover:bg-ink-50 lg:hidden" aria-label={t.common.back}>
              <ArrowLeft className="size-5" />
            </Link>
            <CompanyAvatar name={other.legalName} logoUrl={other.logoUrl} size={40} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold text-ink-950">{other.legalName}</p>
              <Link href={`/machines/${conv.machine.id}`} className="block truncate text-[12.5px] text-ink-500 hover:underline">
                {t.messages.about}: {conv.machine.title}
              </Link>
            </div>
            {other.verificationStatus === "VERIFIED" && <ShieldCheck className="size-5 shrink-0 text-success" aria-label={t.trust.verified} />}
          </div>

          {/* contact disclosure */}
          <div className="border-b border-ink-100 bg-ink-50/70 px-4 py-3 text-[13px]">
            {conv.contact ? (
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
                <span className="font-semibold text-ink-900">{t.messages.contactCard}:</span>
                <span className="inline-flex items-center gap-1.5"><UserRound className="size-3.5" />{conv.contact.name}</span>
                <a href={`mailto:${conv.contact.email}`} className="inline-flex items-center gap-1.5 hover:underline"><Mail className="size-3.5" />{conv.contact.email}</a>
                {conv.contact.phone && <a href={`tel:${conv.contact.phone}`} className="inline-flex items-center gap-1.5 hover:underline"><Phone className="size-3.5" />{conv.contact.phone}</a>}
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-ink-600"><Lock className="size-3.5" />{t.messages.contactHidden}</span>
                {conv.iAmSeller && (
                  <ActionButton action={shareContactAction} fields={{ conversationId: id }} confirm={t.messages.shareContactConfirm}>
                    {t.messages.shareContact}
                  </ActionButton>
                )}
              </div>
            )}
          </div>

          <ol className="flex-1 space-y-3 overflow-y-auto px-4 py-5">
            {conv.messages.map((msg) => {
              if (msg.kind === "SYSTEM") {
                return (
                  <li key={msg.id} className="flex justify-center">
                    <span className="max-w-md rounded-full bg-ink-100 px-3 py-1 text-center text-[12px] text-ink-600">
                      {t.messages.systemSender} · {systemText(msg.body)}
                    </span>
                  </li>
                );
              }
              const mine = msg.senderCompanyId === s.company.id;
              return (
                <li key={msg.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
                  <div className={cn("max-w-[80%] rounded-2xl px-4 py-2.5 text-[14px] leading-relaxed", mine ? "rounded-br-md bg-ink-950 text-white" : "rounded-bl-md bg-ink-100 text-ink-900")}>
                    {msg.topic && (
                      <Badge tone={mine ? "brand" : "neutral"} className="mb-1">
                        {t.machine.topics[msg.topic as keyof typeof t.machine.topics] ?? msg.topic}
                      </Badge>
                    )}
                    <p className="whitespace-pre-line">{msg.body}</p>
                    <p className={cn("mt-1 text-[11px]", mine ? "text-ink-400" : "text-ink-500")}>
                      {formatDateTime(msg.createdAt, locale)}
                      {mine && msg.readAt && ` · ${t.messages.read}`}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>

          <ActionForm action={sendMessageAction} resetOnSuccess className="border-t border-ink-100 p-3" showSuccess={false}>
            <input type="hidden" name="conversationId" value={id} />
            <div className="flex items-end gap-2">
              <Textarea name="body" required maxLength={4000} placeholder={t.messages.placeholder} aria-label={t.messages.placeholder} className="min-h-12 flex-1" rows={2} />
              <SubmitButton pendingText={t.common.sending}>{t.common.send}</SubmitButton>
            </div>
            <p className="mt-1.5 text-[11.5px] text-ink-400">{t.messages.privacyNote}</p>
          </ActionForm>
        </Card>
      </div>
      <span className="sr-only">{fmt(t.notifications.unread, { count: 0 })}</span>
    </Container>
  );
}
