import Link from "next/link";
import { Check } from "lucide-react";
import type { Dict } from "@/lib/i18n";
import { cn } from "@/components/ui";

export const STEPS = ["basics", "specs", "photos", "documents", "inspection", "sale"] as const;
export type Step = (typeof STEPS)[number];

export function Steps({ t, current, listingId, done = [] }: { t: Dict; current: Step; listingId?: string; done?: Step[] }) {
  const labels: Record<Step, string> = {
    basics: t.listingForm.stepBasics,
    specs: t.listingForm.stepSpecs,
    photos: t.listingForm.stepPhotos,
    documents: t.listingForm.stepDocuments,
    inspection: t.listingForm.stepInspection,
    sale: t.listingForm.stepSale,
  };
  return (
    <ol className="scrollbar-none -mx-4 mb-6 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      {STEPS.map((step, i) => {
        const active = step === current;
        const complete = done.includes(step);
        const body = (
          <span
            className={cn(
              "flex items-center gap-2 rounded-full border px-3 py-1.5 text-[13px] font-medium whitespace-nowrap transition",
              active ? "border-ink-950 bg-ink-950 text-white" : complete ? "border-ink-200 bg-white text-ink-800" : "border-ink-150 bg-white/60 text-ink-500",
              listingId && !active && "hover:border-ink-400",
            )}
          >
            <span className={cn("num grid size-5 place-items-center rounded-full text-[11px] font-bold", active ? "bg-brand text-ink-950" : complete ? "bg-success text-white" : "bg-ink-100 text-ink-500")}>
              {complete && !active ? <Check className="size-3" /> : i + 1}
            </span>
            {labels[step]}
          </span>
        );
        return (
          <li key={step} className="shrink-0">
            {listingId ? <Link href={`/seller/listings/${listingId}/edit?step=${step}`}>{body}</Link> : body}
          </li>
        );
      })}
    </ol>
  );
}
