import Link from "next/link";
import { cn } from "./ui";

/** Horizontally scrollable section tabs (dashboard areas). */
export function SubNav({ items, active }: { items: { href: string; label: string; count?: number }[]; active: string }) {
  return (
    <nav aria-label="Section" className="scrollbar-none -mx-4 mb-6 flex gap-1 overflow-x-auto border-b border-ink-150 px-4 sm:mx-0 sm:px-0">
      {items.map((item) => {
        const isActive = item.href === active;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "relative flex shrink-0 items-center gap-1.5 px-3 py-3 text-[14px] font-medium whitespace-nowrap transition",
              isActive ? "text-ink-950" : "text-ink-500 hover:text-ink-900",
            )}
          >
            {item.label}
            {item.count !== undefined && item.count > 0 && (
              <span className={cn("num rounded-full px-1.5 text-[11px] font-semibold", isActive ? "bg-brand text-ink-950" : "bg-ink-100 text-ink-600")}>
                {item.count}
              </span>
            )}
            {isActive && <span className="absolute inset-x-2 -bottom-px h-[3px] rounded-t-full bg-ink-950" />}
          </Link>
        );
      })}
    </nav>
  );
}
