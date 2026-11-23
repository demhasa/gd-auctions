"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, ChevronDown, Clock, Gavel, Info, Loader2, ShieldCheck, TrendingUp, WifiOff, Zap } from "lucide-react";
import type { AuctionState } from "@/lib/auctions/engine";
import { useI18n } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/format";
import { formatCents, parseUserAmount } from "@/lib/money";
import { formatTimeWithSeconds } from "@/lib/time";
import { Alert, Badge, buttonClass, cn } from "@/components/ui";
import { Countdown } from "./countdown";
import { useOnline } from "./online";

export type ViewerKind = "anon" | "seller" | "own" | "unverified" | "buyer" | "admin";

function newKey() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function durationLabel(sec: number, locale: "en" | "de") {
  const min = Math.round(sec / 60);
  if (sec % 60 === 0) return locale === "de" ? `${min} Minuten` : `${min} minutes`;
  return locale === "de" ? `${sec} Sekunden` : `${sec} seconds`;
}

export function BidPanel({
  initial,
  viewer,
  loginHref,
}: {
  initial: AuctionState;
  viewer: ViewerKind;
  loginHref: string;
}) {
  const { t, locale } = useI18n();
  const online = useOnline();
  const [state, setState] = useState(initial);
  const [offset, setOffset] = useState(() => new Date(initial.serverTime).getTime() - Date.now());
  const [stale, setStale] = useState(false);
  const [amount, setAmount] = useState(() => String(initial.minimumCents / 100));
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "danger" | "warning"; text: string } | null>(null);
  const [flash, setFlash] = useState(0);
  const keyRef = useRef<{ key: string; amount: string } | null>(null);
  const inFlight = useRef<AbortController | null>(null);
  const lastAction = useRef(0);
  const prevPrice = useRef(initial.currentCents);

  const live = state.phase === "LIVE" || state.phase === "ENDING";

  const refresh = useCallback(async () => {
    if (inFlight.current) return; // never overlap requests
    const controller = new AbortController();
    inFlight.current = controller;
    const startedAt = Date.now();
    try {
      const res = await fetch(`/api/auctions/${state.id}`, { cache: "no-store", signal: controller.signal });
      if (!res.ok) throw new Error(String(res.status));
      const next = (await res.json()) as AuctionState;
      // Ignore responses that started before our own last action (they may be older than what we know).
      if (startedAt < lastAction.current) return;
      setOffset(new Date(next.serverTime).getTime() - Date.now());
      setState(next);
      setStale(false);
    } catch (error) {
      if ((error as Error).name !== "AbortError") setStale(true);
    } finally {
      inFlight.current = null;
    }
  }, [state.id]);

  // Poll faster near the end of the auction; stop polling once closed.
  useEffect(() => {
    if (state.phase === "CLOSED" || state.phase === "CANCELLED") return;
    const remaining = new Date(state.endsAt).getTime() - (Date.now() + offset);
    const interval = remaining < 3 * 60_000 ? 2000 : remaining < 60 * 60_000 ? 4000 : 8000;
    const id = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, interval);
    return () => clearInterval(id);
  }, [refresh, state.phase, state.endsAt, offset]);

  useEffect(() => {
    const onOnline = () => void refresh();
    const onVisible = () => document.visibilityState === "visible" && void refresh();
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisible);
      inFlight.current?.abort();
    };
  }, [refresh]);

  // Highlight price changes and keep the suggested amount at least the new minimum.
  useEffect(() => {
    if (state.currentCents !== prevPrice.current) {
      prevPrice.current = state.currentCents;
      setFlash((f) => f + 1);
      setAmount((a) => {
        const cents = parseUserAmount(a);
        return cents === null || cents < state.minimumCents ? String(state.minimumCents / 100) : a;
      });
    }
  }, [state.currentCents, state.minimumCents]);

  async function submitBid(confirmHigh = false) {
    if (!online) {
      setMessage({ tone: "danger", text: t.auction.errors.OFFLINE });
      return;
    }
    const cents = parseUserAmount(amount);
    if (cents === null) {
      setMessage({ tone: "danger", text: t.auction.errors.INVALID_AMOUNT });
      return;
    }
    // Same amount → same idempotency key (safe retry); new amount → new key.
    if (!keyRef.current || keyRef.current.amount !== amount) keyRef.current = { key: newKey(), amount };
    setSubmitting(true);
    setMessage(null);
    lastAction.current = Date.now();
    try {
      const res = await fetch(`/api/auctions/${state.id}/bids`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: (cents / 100).toFixed(2), idempotencyKey: keyRef.current.key, confirmHigh }),
      });
      const data = await res.json();
      if (data.ok) {
        keyRef.current = null;
        setMessage({ tone: "success", text: fmt(t.auction.bidPlaced, { amount: formatCents(data.amountCents, locale) }) });
        await refresh();
      } else if (data.code === "CONFIRM_HIGH_BID") {
        const ok = window.confirm(
          fmt(t.auction.confirmHigh, { amount: formatCents(cents, locale), minimum: formatCents(data.minimumCents, locale) }),
        );
        if (ok) {
          setSubmitting(false);
          return submitBid(true);
        }
      } else {
        const tpl = (t.auction.errors as Record<string, string>)[data.code] ?? t.common.errorGeneric;
        setMessage({ tone: "danger", text: fmt(tpl, { minimum: data.minimumCents ? formatCents(data.minimumCents, locale) : "" }) });
        keyRef.current = null;
        await refresh();
      }
    } catch {
      // Network error: the bid may or may not have arrived. Keep the key so a retry is idempotent.
      setMessage({ tone: "warning", text: t.common.reconnecting });
      setStale(true);
    } finally {
      setSubmitting(false);
    }
  }

  async function buyNow() {
    if (!state.buyNowCents || !online) return;
    if (!window.confirm(fmt(t.auction.buyNowConfirm, { price: formatCents(state.buyNowCents, locale) }))) return;
    setSubmitting(true);
    lastAction.current = Date.now();
    try {
      const res = await fetch(`/api/auctions/${state.id}/buy-now`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idempotencyKey: newKey() }),
      });
      const data = await res.json();
      setMessage(
        data.ok
          ? { tone: "success", text: t.auction.buyNowDone }
          : { tone: "danger", text: (t.auction.errors as Record<string, string>)[data.code] ?? t.common.errorGeneric },
      );
      await refresh();
    } catch {
      setMessage({ tone: "warning", text: t.common.reconnecting });
    } finally {
      setSubmitting(false);
    }
  }

  const price = state.currentCents ?? state.startingCents;
  const canBid = viewer === "buyer" && live && online && !stale;
  const steps = [1, 2, 5].map((n) => state.minimumCents + (n - 1) * state.incrementCents);

  return (
    <section aria-labelledby="auction-title" className="card overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-ink-100 bg-ink-950 px-5 py-3 text-white">
        <h2 id="auction-title" className="flex items-center gap-2 text-[14px] font-semibold">
          <Gavel className="size-4 text-brand" aria-hidden /> {t.auction.title}
        </h2>
        <Badge tone={live ? "brand" : "neutral"} className={cn(!live && "bg-white/10 text-white ring-white/20")}>
          {live && <span className="size-1.5 animate-[pulse-dot_1.6s_ease-in-out_infinite] rounded-full bg-ink-950" />}
          {t.status.auction[state.phase]}
        </Badge>
      </div>

      <div className="p-5">
        {(stale || !online) && (
          <div role="status" className="mb-4 flex items-center gap-2 rounded-lg bg-warning-50 px-3 py-2 text-[13px] font-medium text-warning">
            {online ? <Loader2 className="size-4 animate-spin" /> : <WifiOff className="size-4" />}
            {online ? t.auction.stale : t.auction.offline}
          </div>
        )}

        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-[13px] text-ink-500">{state.currentCents ? t.auction.currentBid : t.auction.startingPrice}</p>
            <p key={flash} className="num -mx-1 animate-[flash_1.2s_ease-out] rounded-md px-1 font-display text-[38px] leading-none font-extrabold text-ink-950">
              {formatCents(price, locale)}
            </p>
            <p className="mt-1.5 text-[12px] text-ink-400">{t.common.exclVat}</p>
          </div>
          <div className="text-right">
            <p className="text-[13px] text-ink-500">{state.phase === "UPCOMING" ? t.auction.startsAt : t.auction.timeLeft}</p>
            <p className="font-display text-[20px] font-bold text-ink-950">
              {state.phase === "CLOSED" || state.phase === "CANCELLED" ? (
                t.market.ended
              ) : (
                <Countdown
                  to={state.phase === "UPCOMING" ? state.startsAt : state.endsAt}
                  serverOffsetMs={offset}
                  endedLabel={t.market.ended}
                  onEnd={() => setTimeout(() => void refresh(), 1200)}
                />
              )}
            </p>
            {state.extensionCount > 0 && <p className="mt-1 text-[12px] font-semibold text-warning">{fmt(t.auction.extended, { count: state.extensionCount })}</p>}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2 text-center text-[12.5px]">
          <div className="rounded-lg bg-ink-50 px-2 py-2">
            <p className="num font-semibold text-ink-950">{state.bidCount}</p>
            <p className="text-ink-500">{fmt(t.auction.bidCount, { count: "" }).trim()}</p>
          </div>
          <div className="rounded-lg bg-ink-50 px-2 py-2">
            <p className="num font-semibold text-ink-950">{state.bidderCount}</p>
            <p className="text-ink-500">{fmt(t.auction.bidders, { count: "" }).trim()}</p>
          </div>
          <div className="rounded-lg bg-ink-50 px-2 py-2">
            <p className="num font-semibold text-ink-950">{formatCents(state.incrementCents, locale)}</p>
            <p className="text-ink-500">{t.auction.increment}</p>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-[12.5px]">
          {state.hasReserve ? (
            <Badge tone={state.reserveMet ? "success" : "warning"}>{state.reserveMet ? t.auction.reserveMet : t.auction.reserveNotMet}</Badge>
          ) : (
            <Badge tone="neutral">{t.auction.noReserve}</Badge>
          )}
          <span className="inline-flex items-center gap-1 text-ink-500">
            <Clock className="size-3.5" />
            {t.auction.endsAt}: <span className="num">{formatTimeWithSeconds(state.endsAt, locale)}</span>
          </span>
        </div>

        {viewer === "buyer" && state.viewer.isLeading && live && (
          <Alert tone="success" className="mt-4">
            <span className="font-semibold">{t.auction.youLead}</span>
          </Alert>
        )}
        {viewer === "buyer" && state.viewer.hasBid && !state.viewer.isLeading && live && (
          <Alert tone="warning" className="mt-4">
            <span className="font-semibold">{t.auction.youOutbid}</span>
          </Alert>
        )}

        {/* ── actions ── */}
        <div className="mt-5">
          {live && viewer === "buyer" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submitBid();
              }}
            >
              <label htmlFor="bid-amount" className="mb-1.5 flex items-center justify-between text-[13px] font-semibold text-ink-800">
                {t.auction.yourBid}
                <span className="font-normal text-ink-500">
                  {t.auction.minimumBid}: <span className="num font-semibold text-ink-900">{formatCents(state.minimumCents, locale)}</span>
                </span>
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-400">€</span>
                  <input
                    id="bid-amount"
                    inputMode="decimal"
                    autoComplete="off"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="field-input num h-12 pl-7 text-[18px] font-semibold"
                    disabled={!canBid || submitting}
                  />
                </div>
                <button type="submit" disabled={!canBid || submitting} className={buttonClass("brand", "lg", "min-w-[150px]")}>
                  {submitting ? <Loader2 className="size-4 animate-spin" /> : <Gavel className="size-4" />}
                  {submitting ? t.auction.placing : t.auction.placeBid}
                </button>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {steps.map((c) => (
                  <button
                    key={c}
                    type="button"
                    disabled={!canBid}
                    onClick={() => setAmount(String(c / 100))}
                    className="num rounded-md border border-ink-200 bg-white px-2.5 py-1 text-[12.5px] font-medium text-ink-700 hover:border-ink-400 disabled:opacity-50"
                  >
                    {formatCents(c, locale)}
                  </button>
                ))}
              </div>
            </form>
          )}

          {live && viewer === "buyer" && state.buyNowAvailable && state.buyNowCents && (
            <button
              type="button"
              disabled={!canBid || submitting}
              onClick={() => void buyNow()}
              className={buttonClass("primary", "md", "mt-3 w-full")}
            >
              <Zap className="size-4 text-brand" />
              {t.auction.buyNow} · <span className="num">{formatCents(state.buyNowCents, locale)}</span>
            </button>
          )}

          {live && viewer === "anon" && (
            <Link href={loginHref} className={buttonClass("brand", "lg", "w-full")}>
              <Gavel className="size-4" /> {t.auction.loginToBid}
            </Link>
          )}
          {live && viewer === "unverified" && (
            <Alert tone="warning" action={<Link href="/verification" className="link text-sm">{t.seller.verifyNow}</Link>}>
              {t.auction.verifyToBid}
            </Alert>
          )}
          {live && viewer === "seller" && <Alert tone="info">{t.auction.sellersCannotBid}</Alert>}
          {viewer === "own" && <Alert tone="info">{t.auction.ownAuction}</Alert>}
          {state.phase === "UPCOMING" && <Alert tone="info">{t.auction.notStarted}</Alert>}
          {(state.phase === "CLOSED" || state.phase === "CANCELLED") && (
            <Alert tone={state.viewer.isLeading ? "success" : "info"} title={t.auction.endedTitle}>
              {state.outcome && <p>{t.status.outcome[state.outcome as keyof typeof t.status.outcome]}</p>}
              {state.currentCents ? <p>{fmt(t.auction.endedWinner, { amount: formatCents(state.currentCents, locale) })}</p> : <p>{t.auction.endedNoBids}</p>}
              {state.viewer.isLeading && state.outcome !== "BUY_NOW" && <p className="mt-1 font-medium">{t.auction.endedYouWon}</p>}
              {state.sellerDecision && <p className="mt-1 text-ink-500">{t.status.decision[state.sellerDecision as keyof typeof t.status.decision]}</p>}
            </Alert>
          )}

          {message && (
            <Alert tone={message.tone} className="mt-4">
              {message.text}
            </Alert>
          )}
        </div>

        {/* ── bid history ── */}
        <div className="mt-6">
          <h3 className="flex items-center gap-2 text-[13px] font-semibold text-ink-950">
            <TrendingUp className="size-4 text-ink-400" /> {t.auction.history}
          </h3>
          {state.bids.length === 0 ? (
            <p className="mt-2 text-[13px] text-ink-500">{t.auction.noBidsYet}</p>
          ) : (
            <ol className="mt-2 divide-y divide-ink-100 text-[13px]" aria-live="polite">
              {state.bids.map((b, i) => (
                <li key={b.id} className={cn("flex items-center justify-between gap-3 py-2", i === 0 && "font-semibold")}>
                  <span className="flex min-w-0 items-center gap-2">
                    {i === 0 ? <CheckCircle2 className="size-3.5 shrink-0 text-success" /> : <span className="size-3.5 shrink-0" />}
                    <span className="truncate">
                      {b.label.kind === "you" ? t.auction.you : b.label.kind === "company" ? b.label.name : fmt(t.auction.bidderN, { n: b.label.n })}
                    </span>
                    {b.isBuyNow && <Badge tone="dark">{t.auction.buyNow}</Badge>}
                  </span>
                  <span className="flex shrink-0 items-center gap-3">
                    <span className="num hidden text-[12px] font-normal text-ink-400 sm:inline">{formatTimeWithSeconds(b.createdAt, locale)}</span>
                    <span className="num">{formatCents(b.amountCents, locale)}</span>
                  </span>
                </li>
              ))}
            </ol>
          )}
          <Link href={`/machines/${state.machineryId}/bids`} className="mt-2 inline-block text-[13px] font-medium text-ink-600 underline-offset-4 hover:underline">
            {t.auction.viewHistory}
          </Link>
        </div>

        <details className="group mt-5 rounded-lg border border-ink-150 bg-ink-50/60">
          <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-[13px] font-semibold text-ink-800 [&::-webkit-details-marker]:hidden">
            <span className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-ink-400" /> {t.auction.rulesTitle}
            </span>
            <ChevronDown className="size-4 text-ink-400 transition group-open:rotate-180" />
          </summary>
          <ul className="space-y-2 px-4 pb-4 text-[12.5px] leading-relaxed text-ink-600">
            <li className="flex gap-2 font-medium text-ink-800">
              <Info className="mt-0.5 size-3.5 shrink-0" />
              {state.antiSnipe.enabled
                ? fmt(t.auction.antiSnipeRule, {
                    window: durationLabel(state.antiSnipe.windowSec, locale),
                    extension: durationLabel(state.antiSnipe.extensionSec, locale),
                  })
                : t.auction.antiSnipeOff}
            </li>
            {t.auction.rules.map((r) => (
              <li key={r} className="flex gap-2">
                <span className="mt-2 size-1 shrink-0 rounded-full bg-ink-400" />
                {r}
              </li>
            ))}
          </ul>
        </details>
      </div>
    </section>
  );
}
