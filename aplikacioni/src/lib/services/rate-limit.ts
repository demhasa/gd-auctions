import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";

/**
 * Fixed-window rate limiter stored in Postgres, so it holds across all serverless
 * instances. A single atomic upsert increments (or resets) the counter.
 */
export async function rateLimit(key: string, limit: number, windowSec: number): Promise<{ ok: boolean; count: number }> {
  const result = await db.execute<{ count: number }>(sql`
    insert into rate_limits (key, window_start, count) values (${key}, now(), 1)
    on conflict (key) do update set
      count = case when rate_limits.window_start < now() - make_interval(secs => ${windowSec})
                   then 1 else rate_limits.count + 1 end,
      window_start = case when rate_limits.window_start < now() - make_interval(secs => ${windowSec})
                   then now() else rate_limits.window_start end
    returning count`);
  const count = Number(result.rows[0]?.count ?? 0);
  return { ok: count <= limit, count };
}
