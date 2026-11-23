import "server-only";
import { Pool, neonConfig } from "@neondatabase/serverless";
import { drizzle, type NeonDatabase } from "drizzle-orm/neon-serverless";
import ws from "ws";
import * as schema from "./schema";

/**
 * One pooled WebSocket connection pool per server instance.
 * The WebSocket driver (not neon-http) is used because the auction engine needs
 * interactive transactions with `SELECT … FOR UPDATE` row locks.
 */
neonConfig.webSocketConstructor = ws;

type Db = NeonDatabase<typeof schema>;
const globalForDb = globalThis as unknown as { gdPool?: Pool; gdDb?: Db };

function createDb(): Db {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not configured.");
  const pool = new Pool({ connectionString: url, max: 5 });
  globalForDb.gdPool = pool;
  return drizzle(pool, { schema });
}

export const db: Db = new Proxy({} as Db, {
  get(_target, prop, receiver) {
    if (!globalForDb.gdDb) globalForDb.gdDb = createDb();
    return Reflect.get(globalForDb.gdDb, prop, receiver);
  },
});

export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export type DbOrTx = Db | Tx;
export { schema };
