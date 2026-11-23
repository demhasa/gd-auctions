// Development helper: runs one SQL statement against the database in .env.local (use with care).
import { config } from "dotenv"; import { neon } from "@neondatabase/serverless";
config({ path: ".env.local" });
const sql = neon(process.env.DATABASE_URL);
const rows = await sql.query(process.argv[2]);
console.table(rows);
