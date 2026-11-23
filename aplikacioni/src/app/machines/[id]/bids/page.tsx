import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { browseBlock } from "@/lib/access";
import { getAuctionState, latestAuctionForMachine } from "@/lib/auctions/engine";
import { getI18n } from "@/lib/i18n";
import { fmt } from "@/lib/i18n/format";
import { formatCents } from "@/lib/money";
import { formatTimeWithSeconds } from "@/lib/time";
import { getMachineDetail } from "@/lib/services/machine-detail";
import { Badge, Card, Container, EmptyState, PageHeader } from "@/components/ui";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.auction.history };
}

/** Full, immutable bid history. Bidders are anonymised for everyone except the seller and admins. */
export default async function BidHistoryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [{ t, locale }, session] = await Promise.all([getI18n(), getSession()]);
  if (await browseBlock(session)) redirect(`/login?next=/machines/${id}/bids`);
  const d = await getMachineDetail(id, session);
  if (!d) notFound();
  const auction = await latestAuctionForMachine(id);
  const state = auction
    ? await getAuctionState(auction.id, { userId: session?.user.id ?? null, companyId: session?.company?.id ?? null, isAdmin: d.isAdmin }, 1000)
    : null;
  return (
    <Container className="max-w-3xl py-8 sm:py-10">
      <Link href={`/machines/${id}`} className="mb-3 inline-flex items-center gap-1 text-[13px] text-ink-500 hover:text-ink-950">
        <ArrowLeft className="size-4" /> {d.machine.title}
      </Link>
      <PageHeader
        title={t.auction.history}
        subtitle={state ? `${fmt(t.auction.bidCount, { count: state.bidCount })} · ${fmt(t.auction.bidders, { count: state.bidderCount })}` : undefined}
      />
      {!state || state.bids.length === 0 ? (
        <EmptyState title={t.auction.noBidsYet} />
      ) : (
        <Card className="overflow-hidden">
          <table className="w-full text-[14px]">
            <thead className="bg-ink-50 text-left text-[12px] font-semibold tracking-wide text-ink-500 uppercase">
              <tr>
                <th className="px-5 py-3">#</th>
                <th className="px-3 py-3">{t.auction.bidder}</th>
                <th className="px-3 py-3">{t.auction.time}</th>
                <th className="px-5 py-3 text-right">{t.auction.amount}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {state.bids.map((b, i) => (
                <tr key={b.id} className={i === 0 ? "bg-success-50/50 font-semibold" : ""}>
                  <td className="num px-5 py-3 text-ink-400">{state.bids.length - i}</td>
                  <td className="px-3 py-3">
                    {b.label.kind === "you" ? <Badge tone="brand">{t.auction.you}</Badge> : b.label.kind === "company" ? b.label.name : fmt(t.auction.bidderN, { n: b.label.n })}
                    {b.isBuyNow && <Badge tone="dark" className="ml-2">{t.auction.buyNow}</Badge>}
                  </td>
                  <td className="num px-3 py-3 text-[13px] font-normal text-ink-500">{formatTimeWithSeconds(b.createdAt, locale)}</td>
                  <td className="num px-5 py-3 text-right">{formatCents(b.amountCents, locale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      <p className="mt-4 text-[13px] text-ink-500">{t.auction.rules[2]}</p>
    </Container>
  );
}
