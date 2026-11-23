import "server-only";
import { sql, type SQL } from "drizzle-orm";
import { db } from "@/lib/db";
import type { SearchFilters } from "@/lib/db/schema";
import { CONDITIONS } from "@/lib/db/schema";

export const SORTS = ["newest", "ending", "priceAsc", "priceDesc", "bidDesc", "views"] as const;
export type Sort = (typeof SORTS)[number];
export const PAGE_SIZE = 24;

export type MachineCard = {
  id: string;
  title: string;
  manufacturer: string;
  model: string;
  year: number;
  operatingHours: number | null;
  mileageKm: number | null;
  locationCity: string;
  country: string;
  condition: string;
  saleType: "AUCTION" | "FIXED_PRICE";
  fixedPrice: string | null;
  priceNegotiable: boolean;
  vatTreatment: string;
  status: string;
  viewCount: number;
  publishedAt: string | null;
  imageUrl: string | null;
  categorySlug: string;
  categoryEn: string;
  categoryDe: string;
  sellerId: string;
  sellerName: string;
  sellerSlug: string;
  sellerVerified: boolean;
  inspectionSource: string | null;
  inspectionConfirmed: boolean;
  documentCount: number;
  auctionId: string | null;
  startingPrice: string | null;
  currentPrice: string | null;
  bidCount: number;
  startsAt: string | null;
  endsAt: string | null;
  weightKg: string | null;
  powerKw: string | null;
};

const int = (v: string | null | undefined, min = 0, max = 10_000_000) => {
  if (!v) return undefined;
  const digits = v.replace(/[.\s,]/g, ""); // thousands separators only
  if (!/^\d{1,12}$/.test(digits)) return undefined;
  const n = Number(digits);
  return Number.isFinite(n) && n >= min && n <= max ? n : undefined;
};
const str = (v: string | null | undefined, max = 80) => (v && v.trim() ? v.trim().slice(0, max) : undefined);

/** Parses (untrusted) URL search params into validated filters. */
export function parseFilters(params: Record<string, string | string[] | undefined>): {
  filters: SearchFilters;
  sort: Sort;
  page: number;
} {
  const g = (k: string) => {
    const v = params[k];
    return Array.isArray(v) ? v[0] : v;
  };
  const condition = g("condition");
  const saleType = g("saleType");
  const sort = g("sort") as Sort;
  return {
    filters: {
      q: str(g("q"), 100),
      category: str(g("category"), 60),
      manufacturer: str(g("manufacturer")),
      model: str(g("model")),
      yearMin: int(g("yearMin"), 1950, 2100),
      yearMax: int(g("yearMax"), 1950, 2100),
      hoursMax: int(g("hoursMax"), 0, 1_000_000),
      priceMin: int(g("priceMin")),
      priceMax: int(g("priceMax")),
      location: str(g("location"), 60),
      condition: condition && (CONDITIONS as readonly string[]).includes(condition) ? condition : undefined,
      saleType: saleType === "AUCTION" || saleType === "FIXED_PRICE" ? saleType : undefined,
      verifiedOnly: g("verified") === "1" || undefined,
      inspectionOnly: g("inspection") === "1" || undefined,
    },
    sort: SORTS.includes(sort) ? sort : "newest",
    page: Math.max(1, Math.min(500, int(g("page"), 1, 500) ?? 1)),
  };
}

export function filtersToQuery(filters: SearchFilters, extra: Record<string, string | number | undefined> = {}): string {
  const q = new URLSearchParams();
  const set = (k: string, v: unknown) => {
    if (v !== undefined && v !== null && v !== "" && v !== false) q.set(k, v === true ? "1" : String(v));
  };
  set("q", filters.q);
  set("category", filters.category);
  set("manufacturer", filters.manufacturer);
  set("model", filters.model);
  set("yearMin", filters.yearMin);
  set("yearMax", filters.yearMax);
  set("hoursMax", filters.hoursMax);
  set("priceMin", filters.priceMin);
  set("priceMax", filters.priceMax);
  set("location", filters.location);
  set("condition", filters.condition);
  set("saleType", filters.saleType);
  set("verified", filters.verifiedOnly);
  set("inspection", filters.inspectionOnly);
  for (const [k, v] of Object.entries(extra)) set(k, v);
  return q.toString();
}

/** Builds a safe prefix tsquery: "lieb r 93" → 'lieb:* & r:* & 93:*'. */
export function toPrefixTsQuery(q: string): string | null {
  const terms = q
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .slice(0, 8)
    .map((t) => `${t}:*`);
  return terms.length ? terms.join(" & ") : null;
}

const PRICE = sql`coalesce(a.current_price, a.starting_price, m.fixed_price)`;

function whereClauses(f: SearchFilters): SQL[] {
  const w: SQL[] = [
    sql`m.status = 'ACTIVE'`,
    sql`(m.sale_type = 'FIXED_PRICE' or a.id is not null)`,
    sql`s.verification_status not in ('SUSPENDED')`,
  ];
  if (f.q) {
    const tsq = toPrefixTsQuery(f.q);
    if (tsq) {
      w.push(
        sql`(m.search_vector @@ to_tsquery('simple', ${tsq}) or c.name_en ilike ${"%" + f.q + "%"} or c.name_de ilike ${"%" + f.q + "%"})`,
      );
    }
  }
  if (f.category) w.push(sql`c.slug = ${f.category}`);
  if (f.manufacturer) w.push(sql`lower(m.manufacturer) = lower(${f.manufacturer})`);
  if (f.model) w.push(sql`m.model ilike ${"%" + f.model + "%"}`);
  if (f.yearMin) w.push(sql`m.year >= ${f.yearMin}`);
  if (f.yearMax) w.push(sql`m.year <= ${f.yearMax}`);
  if (f.hoursMax !== undefined) w.push(sql`(m.operating_hours is null or m.operating_hours <= ${f.hoursMax})`);
  if (f.priceMin) w.push(sql`${PRICE} >= ${f.priceMin}`);
  if (f.priceMax) w.push(sql`${PRICE} <= ${f.priceMax}`);
  if (f.location) {
    w.push(sql`(m.location_city ilike ${"%" + f.location + "%"} or m.location_postal_code like ${f.location + "%"})`);
  }
  if (f.condition) w.push(sql`m.condition = ${f.condition}`);
  if (f.saleType) w.push(sql`m.sale_type = ${f.saleType}`);
  if (f.verifiedOnly) w.push(sql`s.verification_status = 'VERIFIED'`);
  if (f.inspectionOnly) w.push(sql`i.id is not null`);
  return w;
}

const ORDER: Record<Sort, SQL> = {
  newest: sql`m.published_at desc nulls last`,
  ending: sql`a.ends_at asc nulls last, m.published_at desc`,
  priceAsc: sql`${PRICE} asc`,
  priceDesc: sql`${PRICE} desc`,
  bidDesc: sql`a.current_price desc nulls last, ${PRICE} desc`,
  views: sql`m.view_count desc`,
};

const BASE_FROM = sql`
  from machinery m
  join machinery_categories c on c.id = m.category_id
  join companies s on s.id = m.seller_company_id
  left join auctions a on a.machinery_id = m.id and a.status = 'ACTIVE'
  left join inspections i on i.machinery_id = m.id`;

const CARD_SELECT = sql`
  select m.id, m.title, m.manufacturer, m.model, m.year, m.operating_hours as "operatingHours",
    m.mileage_km as "mileageKm", m.location_city as "locationCity", m.country, m.condition,
    m.sale_type as "saleType", m.fixed_price as "fixedPrice", m.price_negotiable as "priceNegotiable",
    m.vat_treatment as "vatTreatment", m.status, m.view_count as "viewCount", m.published_at as "publishedAt",
    (select url from machinery_images mi where mi.machinery_id = m.id order by mi.is_main desc, mi.position asc limit 1) as "imageUrl",
    c.slug as "categorySlug", c.name_en as "categoryEn", c.name_de as "categoryDe",
    s.id as "sellerId", s.legal_name as "sellerName", s.slug as "sellerSlug",
    (s.verification_status = 'VERIFIED') as "sellerVerified",
    i.source as "inspectionSource", (i.platform_confirmed_at is not null) as "inspectionConfirmed",
    (select count(*)::int from machinery_documents d where d.machinery_id = m.id) as "documentCount",
    a.id as "auctionId", a.starting_price as "startingPrice", a.current_price as "currentPrice",
    coalesce(a.bid_count, 0) as "bidCount", a.starts_at as "startsAt", a.ends_at as "endsAt",
    (select value_number from machinery_attributes x where x.machinery_id = m.id and x.key = 'operating_weight_kg') as "weightKg",
    (select value_number from machinery_attributes x where x.machinery_id = m.id and x.key = 'engine_power_kw') as "powerKw"`;

function normalize(rows: Record<string, unknown>[]): MachineCard[] {
  return rows.map((r) => ({
    ...(r as unknown as MachineCard),
    publishedAt: r.publishedAt ? new Date(r.publishedAt as string).toISOString() : null,
    startsAt: r.startsAt ? new Date(r.startsAt as string).toISOString() : null,
    endsAt: r.endsAt ? new Date(r.endsAt as string).toISOString() : null,
    bidCount: Number(r.bidCount ?? 0),
    documentCount: Number(r.documentCount ?? 0),
  }));
}

export async function searchMachinery(filters: SearchFilters, sort: Sort = "newest", page = 1, pageSize = PAGE_SIZE) {
  const where = sql.join(whereClauses(filters), sql` and `);
  const [rows, count] = await Promise.all([
    db.execute(sql`${CARD_SELECT} ${BASE_FROM} where ${where} order by ${ORDER[sort]}, m.id
      limit ${pageSize} offset ${(page - 1) * pageSize}`),
    db.execute<{ n: number }>(sql`select count(*)::int as n ${BASE_FROM} where ${where}`),
  ]);
  const total = Number(count.rows[0]?.n ?? 0);
  return { items: normalize(rows.rows), total, pages: Math.max(1, Math.ceil(total / pageSize)) };
}

/** Cards for explicit ids (comparison, favorites) — regardless of availability. */
export async function machineCardsByIds(ids: string[]): Promise<MachineCard[]> {
  const valid = ids.filter((id) => /^[0-9a-f-]{36}$/i.test(id)).slice(0, 50);
  if (valid.length === 0) return [];
  const rows = await db.execute(sql`${CARD_SELECT}
    from machinery m
    join machinery_categories c on c.id = m.category_id
    join companies s on s.id = m.seller_company_id
    left join lateral (select * from auctions ax where ax.machinery_id = m.id order by (ax.status = 'ACTIVE') desc, ax.created_at desc limit 1) a on true
    left join inspections i on i.machinery_id = m.id
    where m.id in (${sql.join(valid.map((id) => sql`${id}::uuid`), sql`, `)}) and m.status <> 'REMOVED'`);
  const byId = new Map(normalize(rows.rows).map((c) => [c.id, c]));
  return valid.map((id) => byId.get(id)).filter((c): c is MachineCard => !!c);
}

/** True when the given machine is visible in the marketplace under these filters. */
export async function machineMatchesFilters(machineryId: string, filters: SearchFilters): Promise<boolean> {
  const where = sql.join([...whereClauses(filters), sql`m.id = ${machineryId}::uuid`], sql` and `);
  const r = await db.execute(sql`select 1 ${BASE_FROM} where ${where} limit 1`);
  return r.rows.length > 0;
}

export async function facetOptions() {
  const [manufacturers, categories] = await Promise.all([
    db.execute<{ manufacturer: string; n: number }>(sql`
      select m.manufacturer, count(*)::int as n from machinery m
      left join auctions a on a.machinery_id = m.id and a.status = 'ACTIVE'
      where m.status = 'ACTIVE' and (m.sale_type = 'FIXED_PRICE' or a.id is not null)
      group by m.manufacturer order by m.manufacturer`),
    db.execute<{ slug: string; name_en: string; name_de: string; n: number }>(sql`
      select c.slug, c.name_en, c.name_de,
        (select count(*)::int from machinery m left join auctions a on a.machinery_id = m.id and a.status = 'ACTIVE'
         where m.category_id = c.id and m.status = 'ACTIVE' and (m.sale_type = 'FIXED_PRICE' or a.id is not null)) as n
      from machinery_categories c where c.is_active order by c.sort_order, c.name_en`),
  ]);
  return { manufacturers: manufacturers.rows, categories: categories.rows };
}
