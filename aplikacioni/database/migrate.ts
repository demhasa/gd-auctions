/**
 * Applies SQL migrations from database/migrations to the Neon database.
 * Uses the direct (unpooled) connection. Run: npm run db:migrate
 */
import { config } from "dotenv";
import { Pool, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import { migrate } from "drizzle-orm/neon-serverless/migrator";
import ws from "ws";

config({ path: ".env.local" });
neonConfig.webSocketConstructor = ws;

const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not configured.");

async function main() {
  const pool = new Pool({ connectionString: url });
  const db = drizzle(pool);
  const started = Date.now();
  await migrate(db, { migrationsFolder: "./database/migrations" });
  console.log(`Migrations applied in ${Date.now() - started} ms.`);
  await pool.end();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
