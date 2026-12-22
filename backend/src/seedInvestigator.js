/**
 * Seed development investigator account.
 * Usage: node src/seedInvestigator.js
 * Or: npm run seed
 *
 * Env-controlled:
 *  SEED_INVESTIGATOR_EMAIL (default: investigator@muleguard.local)
 *  SEED_INVESTIGATOR_PASSWORD (default: MuleGuard123! - demo only)
 *  SEED_INVESTIGATOR_NAME (default: Lead Investigator)
 *  SEED_INVESTIGATOR_ROLE (default: investigator)
 *
 * Safety: In production (NODE_ENV=production) requires explicit SEED_ALLOW_PRODUCTION=1
 * or the seed will refuse to run to avoid leaking dev credentials.
 *
 * This module now exports `seedInvestigator()` for programmatic use (e.g. server startup)
 * while keeping `node src/seedInvestigator.js` CLI behavior identical.
 */
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import bcrypt from "bcryptjs";
import pg from "pg";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
dotenv.config({ path: path.resolve(__dirname, "../.env") });
dotenv.config();

function getSeedConfig() {
  const shouldUseSsl = (() => {
    if (process.env.DB_SSL === "true" || process.env.PGSSLMODE === "require") return true;
    if (process.env.NODE_ENV === "production") {
      const url = (process.env.DATABASE_URL || "").toLowerCase();
      if (url.includes("render.com") || url.includes("neon.tech") || url.includes("supabase") || url.includes("amazonaws.com") || url.includes("sslmode=require")) return true;
    }
    return false;
  })();
  return {
    dbUrl: process.env.DATABASE_URL || "postgresql://postgres:postgres@localhost:5432/muleguard",
    bcryptRounds: parseInt(process.env.BCRYPT_ROUNDS || "12", 10),
    useSsl: shouldUseSsl,
    email: (process.env.SEED_INVESTIGATOR_EMAIL || "investigator@muleguard.local").trim().toLowerCase(),
    password: process.env.SEED_INVESTIGATOR_PASSWORD || "MuleGuard123!",
    name: process.env.SEED_INVESTIGATOR_NAME || "Lead Investigator",
    role: (process.env.SEED_INVESTIGATOR_ROLE || "investigator").trim(),
    allowProduction: process.env.SEED_ALLOW_PRODUCTION === "1",
    resetPassword: process.env.SEED_RESET_PASSWORD === "1",
    nodeEnv: process.env.NODE_ENV || "development",
  };
}

/**
 * Idempotent seed — creates investigator if not exists.
 * - Never creates duplicates (UNIQUE LOWER(email))
 * - Does NOT overwrite password unless SEED_RESET_PASSWORD=1
 * - Never logs plaintext password in production
 * - Uses bcrypt with configured rounds
 * Returns { created, exists, email, id, role } or throws.
 */
export async function seedInvestigator(overrides = {}) {
  const cfg = getSeedConfig();
  // Allow programmatic overrides (used only in tests, not in production)
  const email = (overrides.email ?? cfg.email).trim().toLowerCase();
  const password = overrides.password ?? cfg.password;
  const name = overrides.name ?? cfg.name;
  const role = (overrides.role ?? cfg.role).trim();
  const allowProduction = overrides.allowProduction ?? cfg.allowProduction;
  const resetPassword = overrides.resetPassword ?? cfg.resetPassword;
  const nodeEnv = cfg.nodeEnv;

  if (nodeEnv === "production" && !allowProduction) {
    const err = new Error("[seed] Refusing to seed in production without SEED_ALLOW_PRODUCTION=1. Set env vars explicitly.");
    err.status = 403;
    throw err;
  }
  if (!password || password.length < 8) {
    throw Object.assign(new Error("[seed] Password must be at least 8 characters."), { status: 400 });
  }
  if (!["investigator", "analyst", "admin"].includes(role)) {
    throw Object.assign(new Error("[seed] Invalid role. Allowed: investigator, analyst, admin"), { status: 400 });
  }

  const { Pool } = pg;
  const pool = new Pool({
    connectionString: cfg.dbUrl,
    ...(cfg.useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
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
      ALTER TABLE investigators ADD COLUMN IF NOT EXISTS name TEXT NOT NULL DEFAULT 'Investigator';
      ALTER TABLE investigators ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
    `);

    const existing = await pool.query("SELECT id, email, role, password_hash FROM investigators WHERE LOWER(email)=LOWER($1)", [email]);
    if (existing.rows.length > 0) {
      console.log(`[seed] Investigator already exists: ${email} (id=${existing.rows[0].id}, role=${existing.rows[0].role})`);
      // Repair legacy plaintext/invalid password hashes for this seeded account:
      // such a hash can never authenticate via bcrypt, so replacing it with the
      // configured seed password hash restores access without touching other users.
      const existingHash = existing.rows[0].password_hash || "";
      const hasValidBcryptHash = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(existingHash);
      if (resetPassword || !hasValidBcryptHash) {
        const hash = await bcrypt.hash(password, cfg.bcryptRounds);
        await pool.query("UPDATE investigators SET password_hash=$1, name=$2, role=$3, updated_at=NOW() WHERE LOWER(email)=LOWER($4)", [hash, name, role, email]);
        console.log(
          resetPassword
            ? `[seed] Password/name/role updated for ${email}`
            : `[seed] Repaired invalid legacy password hash for ${email} using the seed password`
        );
        await pool.end();
        return { exists: true, updated: true, email, id: existing.rows[0].id, role };
      } else {
        console.log(`[seed] Use SEED_RESET_PASSWORD=1 to update existing account.`);
      }
      await pool.end();
      return { exists: true, created: false, email, id: existing.rows[0].id, role: existing.rows[0].role };
    }

    const hash = await bcrypt.hash(password, cfg.bcryptRounds);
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
    return { created: true, email: res.rows[0].email, id: res.rows[0].id, role: res.rows[0].role };
  } catch (e) {
    console.error("[seed] Failed:", e.message);
    try { await pool.end(); } catch {}
    throw e;
  }
}

// CLI entry — only auto-run when executed directly via `node src/seedInvestigator.js`
const isDirectRun = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isDirectRun) {
  seedInvestigator().then((r) => {
    if (r?.created) console.log("[seed] Done");
    process.exit(0);
  }).catch((e) => {
    // seedInvestigator already logged; ensure non-zero exit for CI
    if (e.status !== 403) console.error(e);
    process.exit(e.status === 403 ? 1 : 1);
  });
}
