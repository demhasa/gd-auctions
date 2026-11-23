import Link from "next/link";
import type { Dict } from "@/lib/i18n";
import type { listConversations } from "@/lib/services/messaging";
import { formatDateTime } from "@/lib/time";
import { CompanyAvatar, cn } from "@/components/ui";

type Conv = Awaited<ReturnType<typeof listConversations>>[number];

export function ConversationList({ items, companyId, activeId, t, locale }: { items: Conv[]; companyId: string; activeId?: string; t: Dict; locale: "en" | "de" }) {
  return (
    <ul className="divide-y divide-ink-100">
      {items.map((c) => {
        const other = c.buyerCompanyId === companyId ? c.sellerName : c.buyerName;
        const preview = c.lastKind === "SYSTEM" ? t.messages.systemSender : c.lastBody;
        return (
          <li key={c.id}>
            <Link href={`/messages/${c.id}`} className={cn("flex gap-3 px-4 py-3.5 transition hover:bg-ink-50", activeId === c.id && "bg-brand-50")}>
              <CompanyAvatar name={other} size={40} />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <p className={cn("truncate text-[14px]", c.unread ? "font-bold text-ink-950" : "font-semibold text-ink-900")}>{other}</p>
                  <span className="shrink-0 text-[11px] text-ink-400">{formatDateTime(c.lastMessageAt, locale)}</span>
                </div>
                <p className="truncate text-[12.5px] font-medium text-ink-600">{c.machineTitle}</p>
                <div className="flex items-center gap-2">
                  <p className="min-w-0 flex-1 truncate text-[12.5px] text-ink-500">{preview}</p>
                  {c.unread > 0 && <span className="num grid min-w-5 place-items-center rounded-full bg-brand px-1.5 text-[11px] font-bold">{c.unread}</span>}
                </div>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
