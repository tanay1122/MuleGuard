import pg from "pg";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { config } from "./config.js";
const { Pool } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Env-aware SSL: local dev = no SSL; production managed Postgres (Render/Neon/etc.) often requires SSL.
// Enabled when config.dbSsl is true; uses rejectUnauthorized:false to accept managed provider certs
// without requiring local CA bundle. Local usage unaffected.
const poolConfig = {
  connectionString: config.dbUrl,
  ...(config.dbSsl ? { ssl: { rejectUnauthorized: false } } : {}),
};

export const pool = new Pool(poolConfig);
export async function checkDb() {
  const client = await pool.connect();
  try {
    await client.query("SELECT 1");
    return true;
  } finally {
    client.release();
  }
}

/**
 * Safe, idempotent startup initialization.
 * Reuses existing db/schema.sql (CREATE TABLE IF NOT EXISTS, CREATE INDEX IF NOT EXISTS).
 * - Never drops/truncates.
 * - Safe when DB is empty or already populated.
 * - Safe for concurrent instances (Postgres handles IF NOT EXISTS with lock).
 * - Prefers loading db/schema.sql file; never duplicates schema in JS.
 */
export async function initDb() {
  const candidates = [
    path.resolve(__dirname, "../../db/schema.sql"),
    path.resolve(__dirname, "../db/schema.sql"),
    path.resolve(process.cwd(), "db/schema.sql"),
    path.resolve(process.cwd(), "../db/schema.sql"),
    path.resolve(process.cwd(), "../../db/schema.sql"),
  ];
  let schemaPath = null;
  let sql = null;
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) {
        schemaPath = p;
        sql = fs.readFileSync(p, "utf-8");
        break;
      }
    } catch {}
  }
  if (!sql) {
    console.warn("[db] schema.sql not found (tried: " + candidates.join(", ") + "). Skipping auto-init. Run: psql \"$DATABASE_URL\" -f db/schema.sql");
    return { skipped: true, reason: "schema.sql not found" };
  }
  if (!sql.trim()) {
    console.warn("[db] schema.sql is empty, skipping");
    return { skipped: true, reason: "empty" };
  }
  console.log(`[db] Initializing schema from ${schemaPath} ...`);
  const client = await pool.connect();
  try {
    // Execute entire schema file as single query; pg supports multiple statements
    await client.query(sql);
    console.log("[db] Schema initialization complete (idempotent)");
    return { ok: true, path: schemaPath };
  } catch (e) {
    console.error("[db] Schema initialization failed:", e.message);
    throw Object.assign(new Error(`DB schema init failed: ${e.message}`), { cause: e });
  } finally {
    client.release();
  }
}
