import app from "./app.js";
import { config } from "./config.js";
import { pool, initDb } from "./db.js";

const HOST = process.env.HOST || "0.0.0.0";

// Safe startup DB initialization — makes empty Render Postgres usable without manual psql.
// Idempotent: CREATE TABLE IF NOT EXISTS, never drops data.
// Errors are surfaced but do not silently prevent startup; health check will still respond.
try {
  const result = await initDb();
  if (result?.skipped) {
    console.warn(`[server] DB init skipped: ${result.reason}`);
  }
} catch (e) {
  console.error("[server] DB init error — server will still start but requests requiring missing tables will fail until schema is applied:", e.message);
  // Do not exit; allow /api/health to still respond for Render health check
}

app.listen(config.port, HOST, () => {
  console.log(`MuleGuard backend listening on http://${HOST}:${config.port} (PORT=${config.port}, NODE_ENV=${process.env.NODE_ENV || "development"})`);
});

process.on("SIGTERM", async () => {
  try { await pool.end(); } catch {}
  process.exit(0);
});
process.on("SIGINT", async () => {
  try { await pool.end(); } catch {}
  process.exit(0);
});
