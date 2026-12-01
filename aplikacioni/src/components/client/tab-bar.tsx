"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  Gavel,
  Heart,
  Home,
  LayoutDashboard,
  LogIn,
  MessageSquare,
  PlusSquare,
  Search,
  Shield,
  Truck,
  User,
} from "lucide-react";
import { cn } from "@/components/ui";

const ICONS = { Bell, Gavel, Heart, Home, LayoutDashboard, LogIn, MessageSquare, PlusSquare, Search, Shield, Truck, User };
export type TabIcon = keyof typeof ICONS;
export type Tab = { href: string; label: string; icon: TabIcon; badge?: number; match?: string[] };

/** Native-style bottom navigation for phones (hidden on desktop). */
export function MobileTabBar({ tabs }: { tabs: Tab[] }) {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Main"
      className="safe-bottom safe-x fixed inset-x-0 bottom-0 z-40 border-t border-ink-150 bg-white/95 backdrop-blur-md md:hidden"
    >
      <ul className="mx-auto grid max-w-lg" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
        {tabs.map((tab) => {
          const Icon = ICONS[tab.icon];
          const active =
            tab.href === "/" ? pathname === "/" : [tab.href, ...(tab.match ?? [])].some((p) => pathname.startsWith(p));
          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                className={cn(
                  "relative flex h-[60px] flex-col items-center justify-center gap-1 text-[10.5px] font-medium transition-colors",
                  active ? "text-ink-950" : "text-ink-400",
                )}
              >
                {active && <span className="absolute top-0 h-[3px] w-8 rounded-b-full bg-brand" />}
                <span className="relative">
                  <Icon className="size-[22px]" strokeWidth={active ? 2.3 : 1.8} aria-hidden />
                  {!!tab.badge && (
                    <span className="num absolute -top-1.5 -right-2 grid min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] leading-4 font-bold text-white">
                      {tab.badge > 9 ? "9+" : tab.badge}
                    </span>
                  )}
                </span>
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
