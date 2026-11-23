import type { Dict } from "@/lib/i18n";
import { SubNav } from "@/components/sub-nav";

export function BuyerNav({ t, active, counts = {} }: { t: Dict; active: string; counts?: Record<string, number> }) {
  return (
    <SubNav
      active={active}
      items={[
        { href: "/buyer", label: t.nav.dashboard },
        { href: "/buyer/bids", label: t.nav.myBids, count: counts.bids },
        { href: "/buyer/watchlist", label: t.nav.watchlist },
        { href: "/buyer/favorites", label: t.nav.favorites },
        { href: "/buyer/purchases", label: t.nav.purchases, count: counts.requests },
        { href: "/saved-searches", label: t.nav.savedSearches },
      ]}
    />
  );
}
