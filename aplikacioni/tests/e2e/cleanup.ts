import { neon } from "@neondatabase/serverless";

/** Every listing the e2e suite creates has a title starting with this prefix. */
export const E2E_TITLE_PREFIX = "E2E ";

/**
 * Removes all listings created by the end-to-end tests (and everything attached to them), so test
 * runs never leave data in the demo accounts.
 *
 * Bids are immutable (trigger `bids_immutable`). The trigger is disabled only inside this single
 * transaction: ALTER TABLE takes an ACCESS EXCLUSIVE lock, so no other session can ever observe the
 * table without its trigger, and the change rolls back together with the deletes on any error.
 */
export async function purgeE2EListings(databaseUrl = process.env.DATABASE_URL): Promise<number> {
  if (!databaseUrl) throw new Error("DATABASE_URL is not configured.");
  const sql = neon(databaseUrl);
  const ids = (await sql`select id from machinery where title like ${E2E_TITLE_PREFIX + "%"}`).map((r) => r.id as string);
  // Notifications carry the machine title, so this also catches ones whose listing is already gone.
  await sql`delete from notifications where params->>'machine' like ${E2E_TITLE_PREFIX + "%"}`;
  if (ids.length === 0) return 0;
  const files = sql`
    select file_id from machinery_images where machinery_id = any(${ids}::uuid[]) and file_id is not null
    union select file_id from machinery_documents where machinery_id = any(${ids}::uuid[])
    union select pdf_file_id from inspections where machinery_id = any(${ids}::uuid[]) and pdf_file_id is not null`;
  const fileIds = (await files).map((r) => r.file_id as string);
  await sql.transaction([
    sql`alter table bids disable trigger bids_immutable`,
    sql`delete from bids where auction_id in (select id from auctions where machinery_id = any(${ids}::uuid[]))`,
    sql`delete from transactions where machinery_id = any(${ids}::uuid[])`,
    sql`delete from auctions where machinery_id = any(${ids}::uuid[])`,
    sql`delete from notifications where link like any(${ids.map((id) => `%${id}%`)}::text[])`,
    sql`delete from machinery where id = any(${ids}::uuid[])`,
    sql`delete from stored_files where id = any(${fileIds}::uuid[])`,
    sql`alter table bids enable trigger bids_immutable`,
  ]);
  return ids.length;
}
