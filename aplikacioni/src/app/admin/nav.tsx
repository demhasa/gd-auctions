"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n } from "@/lib/i18n/client";
import { cn } from "@/components/ui";

export function AdminNav() {
  const { t } = useI18n();
  const path = usePathname();
  const items = [
    { href: "/admin", label: t.admin.overview },
    { href: "/admin/companies", label: t.admin.companies },
    { href: "/admin/listings", label: t.admin.listings },
    { href: "/admin/fraud", label: t.admin.fraud },
    { href: "/admin/reports", label: t.admin.reports },
    { href: "/admin/categories", label: t.admin.categories },
    { href: "/admin/settings", label: t.admin.settings },
    { href: "/admin/audit", label: t.admin.audit },
  ];
  return (
    <nav className="scrollbar-none -mx-4 mb-6 flex gap-1 overflow-x-auto border-b border-ink-150 px-4 sm:mx-0 sm:px-0">
      {items.map((i) => {
        const active = i.href === "/admin" ? path === "/admin" : path.startsWith(i.href);
        return (
          <Link key={i.href} href={i.href} className={cn("relative shrink-0 px-3 py-3 text-[14px] font-medium whitespace-nowrap", active ? "text-ink-950" : "text-ink-500 hover:text-ink-900")}>
            {i.label}
            {active && <span className="absolute inset-x-2 -bottom-px h-[3px] rounded-t-full bg-ink-950" />}
          </Link>
        );
      })}
    </nav>
  );
}
