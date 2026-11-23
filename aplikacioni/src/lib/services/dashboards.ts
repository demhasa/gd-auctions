import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { machineCardsByIds } from "./search";

type Row = Record<string, unknown>;
const rows = async <T extends Row>(q: ReturnType<typeof sql>) => (await db.execute<T>(q)).rows;

/* ───────────────────────────── buyer ───────────────────────────── */

export type BuyerBidRow = {
  auction_id: string;
  machinery_id: string;
  title: string;
  image_url: string | null;
  status: string;
  outcome: string | null;
  seller_decision: string | null;
  ends_at: string;
  current_price: string | null;
  my_max: string;
  my_bids: number;
  leading: boolean;
  last_bid_at: string;
};

/** Every auction the buyer company has bid on, with its own highest bid and leading state. */
export async function buyerBids(companyId: string) {
  return rows<BuyerBidRow>(sql`
    select a.id as auction_id, m.id as machinery_id, m.title,
      (select url from machinery_images mi where mi.machinery_id = m.id order by mi.is_main desc, mi.position limit 1) as image_url,
      a.status, a.outcome, a.seller_decision, a.ends_at, a.current_price,
      max(b.amount) as my_max, count(b.id)::int as my_bids,
      (a.leading_company_id = ${companyId}) as leading, max(b.created_at) as last_bid_at
    from bids b
    join auctions a on a.id = b.auction_id
    join machinery m on m.id = a.machinery_id
    where b.bidder_company_id = ${companyId}
    group by a.id, m.id
    order by (a.status = 'ACTIVE') desc, a.ends_at asc`);
}

export async function buyerOverview(companyId: string, userId: string) {
  const [bids, watched, favs, requests, recent] = await Promise.all([
    buyerBids(companyId),
    rows<{ machinery_id: string }>(sql`
      select a.machinery_id from watched_auctions w join auctions a on a.id = w.auction_id
      where w.user_id = ${userId} order by (a.status = 'ACTIVE') desc, a.ends_at asc limit 12`),
    rows<{ machinery_id: string }>(sql`select machinery_id from favorites where user_id = ${userId} order by created_at desc limit 12`),
    purchaseRequestsForBuyer(companyId),
    rows<{ machinery_id: string }>(sql`select machinery_id from recently_viewed where user_id = ${userId} order by viewed_at desc limit 8`),
  ]);
  const active = bids.filter((b) => b.status === "ACTIVE");
  return {
    bids,
    activeBids: active,
    outbid: active.filter((b) => !b.leading),
    won: bids.filter((b) => b.status === "CLOSED" && b.leading && b.outcome !== "NO_BIDS"),
    watched: await machineCardsByIds(watched.map((w) => w.machinery_id)),
    favorites: await machineCardsByIds(favs.map((f) => f.machinery_id)),
    recent: await machineCardsByIds(recent.map((r) => r.machinery_id)),
    requests,
  };
}

export type PurchaseRow = {
  id: string;
  machinery_id: string;
  title: string;
  image_url: string | null;
  kind: string;
  offered_price: string;
  status: string;
  message: string | null;
  seller_note: string | null;
  created_at: string;
  responded_at: string | null;
  company_name: string;
  company_id: string;
  machine_status: string;
  fixed_price: string | null;
};

export async function purchaseRequestsForBuyer(companyId: string) {
  return rows<PurchaseRow>(sql`
    select pr.id, pr.machinery_id, m.title,
      (select url from machinery_images mi where mi.machinery_id = m.id order by mi.is_main desc, mi.position limit 1) as image_url,
      pr.kind, pr.offered_price, pr.status, pr.message, pr.seller_note, pr.created_at, pr.responded_at,
      c.legal_name as company_name, c.id as company_id, m.status as machine_status, m.fixed_price
    from purchase_requests pr join machinery m on m.id = pr.machinery_id join companies c on c.id = pr.seller_company_id
    where pr.buyer_company_id = ${companyId} order by pr.created_at desc`);
}

export async function purchaseRequestsForSeller(companyId: string, machineryId?: string) {
  return rows<PurchaseRow>(sql`
    select pr.id, pr.machinery_id, m.title,
      (select url from machinery_images mi where mi.machinery_id = m.id order by mi.is_main desc, mi.position limit 1) as image_url,
      pr.kind, pr.offered_price, pr.status, pr.message, pr.seller_note, pr.created_at, pr.responded_at,
      c.legal_name as company_name, c.id as company_id, m.status as machine_status, m.fixed_price
    from purchase_requests pr join machinery m on m.id = pr.machinery_id join companies c on c.id = pr.buyer_company_id
    where pr.seller_company_id = ${companyId} ${machineryId ? sql`and pr.machinery_id = ${machineryId}` : sql``}
    order by (pr.status in ('PENDING','INFO_REQUESTED')) desc, pr.created_at desc`);
}

/* ───────────────────────────── seller ───────────────────────────── */

export type SellerListingRow = {
  id: string;
  title: string;
  status: string;
  sale_type: string;
  fixed_price: string | null;
  view_count: number;
  published_at: string | null;
  created_at: string;
  image_url: string | null;
  auction_id: string | null;
  auction_status: string | null;
  outcome: string | null;
  seller_decision: string | null;
  starting_price: string | null;
  current_price: string | null;
  bid_count: number;
  starts_at: string | null;
  ends_at: string | null;
  open_requests: number;
  watchers: number;
  favorites: number;
};

export async function sellerListings(companyId: string) {
  return rows<SellerListingRow>(sql`
    select m.id, m.title, m.status, m.sale_type, m.fixed_price, m.view_count, m.published_at, m.created_at,
      (select url from machinery_images mi where mi.machinery_id = m.id order by mi.is_main desc, mi.position limit 1) as image_url,
      a.id as auction_id, a.status as auction_status, a.outcome, a.seller_decision, a.starting_price, a.current_price,
      coalesce(a.bid_count, 0) as bid_count, a.starts_at, a.ends_at,
      (select count(*)::int from purchase_requests pr where pr.machinery_id = m.id and pr.status in ('PENDING','INFO_REQUESTED')) as open_requests,
      (select count(*)::int from watched_auctions w where w.auction_id = a.id) as watchers,
      (select count(*)::int from favorites f where f.machinery_id = m.id) as favorites
    from machinery m
    left join lateral (select * from auctions ax where ax.machinery_id = m.id order by ax.created_at desc limit 1) a on true
    where m.seller_company_id = ${companyId}
    order by case m.status when 'ACTIVE' then 0 when 'RESERVED' then 1 when 'DRAFT' then 2 else 3 end, m.created_at desc`);
}

export async function sellerOverview(companyId: string) {
  const listings = await sellerListings(companyId);
  const [stats] = await rows<{
    total_bids: number;
    interested: number;
    pending: number;
    completed_sales: number;
    closed_listings: number;
  }>(sql`
    select
      (select count(*)::int from bids b join auctions a on a.id = b.auction_id where a.seller_company_id = ${companyId}) as total_bids,
      (select count(distinct x.company_id)::int from (
        select b.bidder_company_id as company_id from bids b join auctions a on a.id = b.auction_id where a.seller_company_id = ${companyId}
        union select pr.buyer_company_id from purchase_requests pr where pr.seller_company_id = ${companyId}
        union select c.buyer_company_id from conversations c where c.seller_company_id = ${companyId}
      ) x) as interested,
      (select count(*)::int from purchase_requests where seller_company_id = ${companyId} and status in ('PENDING','INFO_REQUESTED')) as pending,
      (select count(*)::int from transactions where seller_company_id = ${companyId} and status in ('PENDING_AGREEMENT','COMPLETED')) as completed_sales,
      (select count(*)::int from auctions where seller_company_id = ${companyId} and status = 'CLOSED') as closed_listings`);
  const activity = await rows<{ kind: string; company: string; machine: string; machinery_id: string; amount: string | null; at: string }>(sql`
    (select 'bid' as kind, c.legal_name as company, m.title as machine, m.id as machinery_id, b.amount, b.created_at as at
      from bids b join auctions a on a.id = b.auction_id join machinery m on m.id = a.machinery_id join companies c on c.id = b.bidder_company_id
      where a.seller_company_id = ${companyId} order by b.created_at desc limit 8)
    union all
    (select 'request', c.legal_name, m.title, m.id, pr.offered_price, pr.created_at
      from purchase_requests pr join machinery m on m.id = pr.machinery_id join companies c on c.id = pr.buyer_company_id
      where pr.seller_company_id = ${companyId} order by pr.created_at desc limit 5)
    union all
    (select 'message', c.legal_name, m.title, m.id, null, msg.created_at
      from messages msg join machinery m on m.id = msg.machinery_id join companies c on c.id = msg.sender_company_id
      where msg.recipient_company_id = ${companyId} and msg.kind <> 'SYSTEM' order by msg.created_at desc limit 5)
    order by at desc limit 10`);
  const conversion = stats.closed_listings + stats.completed_sales > 0 ? stats.completed_sales / Math.max(1, stats.closed_listings) : null;
  return {
    listings,
    active: listings.filter((l) => l.status === "ACTIVE" && l.auction_status === "ACTIVE"),
    fixedActive: listings.filter((l) => l.status === "ACTIVE" && l.sale_type === "FIXED_PRICE"),
    drafts: listings.filter((l) => l.status === "DRAFT"),
    completed: listings.filter((l) => l.auction_status === "CLOSED"),
    needsDecision: listings.filter((l) => l.auction_status === "CLOSED" && l.seller_decision === "PENDING"),
    views: listings.reduce((s, l) => s + Number(l.view_count), 0),
    stats,
    conversion: conversion === null ? null : Math.min(1, conversion),
    activity,
  };
}

export async function sellerSales(companyId: string) {
  return rows<{
    id: string;
    machinery_id: string;
    title: string;
    buyer: string;
    source: string;
    agreed_price: string;
    status: string;
    created_at: string;
    completed_at: string | null;
  }>(sql`
    select t.id, t.machinery_id, m.title, c.legal_name as buyer, t.source, t.agreed_price, t.status, t.created_at, t.completed_at
    from transactions t join machinery m on m.id = t.machinery_id join companies c on c.id = t.buyer_company_id
    where t.seller_company_id = ${companyId} order by t.created_at desc`);
}
