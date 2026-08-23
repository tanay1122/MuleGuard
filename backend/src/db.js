import pg from "pg";
import { config } from "./config.js";
const { Pool } = pg;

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
