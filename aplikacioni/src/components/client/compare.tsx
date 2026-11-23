"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { GitCompareArrows, X } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/format";
import { cn } from "@/components/ui";

const KEY = "gda-compare";
const EVENT = "gda-compare-change";
const MAX = 4;

function read(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, MAX) : [];
  } catch {
    return [];
  }
}

function snapshot(): string {
  return JSON.stringify(read());
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

/** Comparison selection persisted in localStorage (only listing ids — no personal data). */
export function useCompare(): [string[], (ids: string[]) => void] {
  const ids = JSON.parse(useSyncExternalStore(subscribe, snapshot, () => "[]")) as string[];
  const set = (next: string[]) => {
    localStorage.setItem(KEY, JSON.stringify(next.slice(0, MAX)));
    window.dispatchEvent(new Event(EVENT));
  };
  return [ids, set];
}

export function CompareToggle({ id, className }: { id: string; className?: string }) {
  const { t } = useI18n();
  const [ids, set] = useCompare();
  const active = ids.includes(id);
  const full = !active && ids.length >= MAX;
  return (
    <button
      type="button"
      aria-pressed={active}
      title={full ? t.market.compareMax : active ? t.market.compareRemove : t.market.compareAdd}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (full) {
          window.alert(t.market.compareMax);
          return;
        }
        set(active ? ids.filter((x) => x !== id) : [...ids, id]);
      }}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-[12px] font-semibold transition",
        active ? "border-ink-950 bg-ink-950 text-white" : "border-ink-200 bg-white text-ink-700 hover:border-ink-400",
        className,
      )}
    >
      <GitCompareArrows className="size-3.5" aria-hidden />
      {t.market.compareAdd}
    </button>
  );
}

export function CompareBar() {
  const { t } = useI18n();
  const [ids, set] = useCompare();
  if (ids.length === 0) return null;
  return (
    <div className="fixed inset-x-3 bottom-[calc(72px+env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-xl items-center gap-3 rounded-2xl bg-ink-950 py-2.5 pr-2.5 pl-4 text-white shadow-[var(--shadow-lift)] md:bottom-6">
      <GitCompareArrows className="size-5 shrink-0 text-brand" aria-hidden />
      <span className="flex-1 text-sm font-medium">{fmt(t.market.compareBar, { count: ids.length })}</span>
      <button
        type="button"
        onClick={() => set([])}
        className="grid size-9 place-items-center rounded-lg text-ink-300 hover:bg-white/10"
        aria-label={t.compare.clear}
      >
        <X className="size-4" />
      </button>
      <Link
        href={`/compare?ids=${ids.join(",")}`}
        className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-ink-950 hover:bg-brand-600"
      >
        {t.market.compareNow}
      </Link>
    </div>
  );
}

/** Keeps the comparison selection in sync with the ids shown on the /compare page. */
export function CompareRemove({ id, label }: { id: string; label: string }) {
  const [ids, set] = useCompare();
  return (
    <button
      type="button"
      onClick={() => {
        const next = ids.filter((x) => x !== id);
        set(next);
        window.location.href = next.length ? `/compare?ids=${next.join(",")}` : "/compare";
      }}
      className="text-[12px] font-medium text-ink-500 underline-offset-2 hover:text-danger hover:underline"
    >
      {label}
    </button>
  );
}
