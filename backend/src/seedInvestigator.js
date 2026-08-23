/**
 * Seed development investigator account.
 * Usage: node src/seedInvestigator.js
 * Or: npm run seed
 *
 * Env-controlled:
 *  SEED_INVESTIGATOR_EMAIL (default: investigator@muleguard.local)
 *  SEED_INVESTIGATOR_PASSWORD (default: MuleGuard123! - dev only)
 *  SEED_INVESTIGATOR_NAME (default: Lead Investigator)
 *  SEED_INVESTIGATOR_ROLE (default: investigator)
 *
 * Safety: In production (NODE_ENV=production) requires explicit SEED_ALLOW_PRODUCTION=1
 * or the seed will refuse to run to avoid leaking dev credentials.
 */
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import bcrypt from "bcryptjs";
import pg from "pg";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
dotenv.config();

const shouldUseSsl = (() => {
  if (process.env.DB_SSL === "true" || process.env.PGSSLMODE === "require") return true;
  if (process.env.NODE_ENV === "production") {
    const url = (process.env.DATABASE_URL || "").toLowerCase();
    if (url.includes("render.com") || url.includes("neon.tech") || url.includes("supabase") || url.includes("amazonaws.com") || url.includes("sslmode=require")) return true;
  }
  return false;
})();

const config = {
  dbUrl: process.env.DATABASE_URL || "postgresql://postgres:postgres@localhost:5432/muleguard",
  bcryptRounds: parseInt(process.env.BCRYPT_ROUNDS || "12", 10),
  useSsl: shouldUseSsl,
};

const email = (process.env.SEED_INVESTIGATOR_EMAIL || "investigator@muleguard.local").trim().toLowerCase();
const password = process.env.SEED_INVESTIGATOR_PASSWORD || "MuleGuard123!";
const name = process.env.SEED_INVESTIGATOR_NAME || "Lead Investigator";
const role = (process.env.SEED_INVESTIGATOR_ROLE || "investigator").trim();

if (process.env.NODE_ENV === "production" && process.env.SEED_ALLOW_PRODUCTION !== "1") {
  console.error("[seed] Refusing to seed in production without SEED_ALLOW_PRODUCTION=1. Set env vars explicitly.");
  process.exit(1);
}

if (!password || password.length < 8) {
  console.error("[seed] Password must be at least 8 characters.");
  process.exit(1);
}

if (!["investigator", "analyst", "admin"].includes(role)) {
  console.error("[seed] Invalid role. Allowed: investigator, analyst, admin");
  process.exit(1);
}

async function main() {
  const { Pool } = pg;
  const pool = new Pool({
    connectionString: config.dbUrl,
    ...(config.useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  });

  try {
    // Ensure investigators table exists by applying minimal DDL idempotently
    await pool.query(`
      CREATE TABLE IF NOT EXISTS investigators (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'investigator' CHECK (role IN ('investigator', 'analyst', 'admin')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_investigators_email_unique ON investigators (LOWER(email));
    `);

    const existing = await pool.query("SELECT id, email, role FROM investigators WHERE LOWER(email)=LOWER($1)", [email]);
    if (existing.rows.length > 0) {
      console.log(`[seed] Investigator already exists: ${email} (id=${existing.rows[0].id}, role=${existing.rows[0].role})`);
      // Optionally update password if SEED_RESET_PASSWORD=1
      if (process.env.SEED_RESET_PASSWORD === "1") {
        const hash = await bcrypt.hash(password, config.bcryptRounds);
        await pool.query("UPDATE investigators SET password_hash=$1, name=$2, role=$3, updated_at=NOW() WHERE LOWER(email)=LOWER($4)", [hash, name, role, email]);
        console.log(`[seed] Password/name/role updated for ${email}`);
      } else {
        console.log(`[seed] Use SEED_RESET_PASSWORD=1 to update existing account.`);
      }
      await pool.end();
      return;
    }

    const hash = await bcrypt.hash(password, config.bcryptRounds);
    const res = await pool.query(
      "INSERT INTO investigators (name, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id, email, role",
      [name, email, hash, role]
    );
    console.log(`[seed] Created investigator: ${res.rows[0].email} (id=${res.rows[0].id}, role=${res.rows[0].role})`);
    if (!process.env.SEED_INVESTIGATOR_PASSWORD) {
      console.log(`[seed] Using default dev password. Set SEED_INVESTIGATOR_PASSWORD in .env for custom.`);
    }
    console.log(`[seed] Email: ${email}`);
    // Never log password itself beyond confirmation that seed succeeded in dev
    if (process.env.NODE_ENV !== "production") {
      console.log(`[seed] Dev password: ${password} (change via SEED_INVESTIGATOR_PASSWORD env)`);
    }
    await pool.end();
  } catch (e) {
    console.error("[seed] Failed:", e.message);
    try { await pool.end(); } catch {}
    process.exit(1);
  }
}

main();
