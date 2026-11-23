import Link from "next/link";
import { cn } from "./ui";

/**
 * GD Auctions logo: the official G&D symbol (taken unchanged from gdbaumaschinen.de)
 * paired with the "GD AUCTIONS" wordmark. The symbol path is not redrawn or altered.
 */
const GD_SYMBOL =
  "M310.35.45h0C134,.45.5,65.15.5,141.82c0,78.08,138.71,141.39,309.86,141.39,167.54,0,304.23-60.7,309.86-136.52v105C620.22,329.73,481.49,393,310.35,393V618.55C1007.51,618.56,936.5.45,310.35.45Zm0,125.61v31.53H487.61c-8.28,43.15-69.18,94.09-177.25,94.09h0c-135,0-185.91-61.82-185.91-109.84C124.43,90,182.53,32,310.34,32h0c88.81,0,125.63,28,162,62.53h130a79.4,79.4,0,0,1,16,31.53Z";

export function GdSymbol({ className, title }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 809 619" className={className} role={title ? "img" : undefined} aria-hidden={title ? undefined : true}>
      {title && <title>{title}</title>}
      <path fill="currentColor" d={GD_SYMBOL} />
    </svg>
  );
}

export function Logo({ tone = "dark", className, href = "/" }: { tone?: "dark" | "light"; className?: string; href?: string }) {
  return (
    <Link href={href} className={cn("group flex items-center gap-2.5", className)} aria-label="GD Auctions — home">
      <GdSymbol className={cn("h-7 w-auto transition-transform group-hover:-rotate-3", tone === "dark" ? "text-ink-950" : "text-white")} />
      <span className="flex flex-col leading-none">
        <span
          className={cn("font-display text-[17px] font-extrabold tracking-[-0.01em]", tone === "dark" ? "text-ink-950" : "text-white")}
          style={{ fontVariationSettings: '"wdth" 100' }}
        >
          GD
          <span className="ml-1 rounded-[3px] bg-brand px-1 py-px text-ink-950">AUCTIONS</span>
        </span>
      </span>
    </Link>
  );
}
