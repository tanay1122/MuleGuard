import app from "./app.js";
import { config } from "./config.js";
import { pool, initDb } from "./db.js";

const HOST = process.env.HOST || "0.0.0.0";

// Fail loudly in logs on missing auth configuration instead of only returning a
// masked 500 later when someone tries to log in.
if (!config.jwtSecret || config.jwtSecret.length < 32) {
  console.error("[config] JWT_SECRET is missing or shorter than 32 characters. Login will fail with 503 until it is set in the server environment.");
}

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

// Optional startup seed — ONLY when explicitly enabled for demo/production.
// Reuses existing seedInvestigator.js logic (bcrypt, idempotent, no overwrite unless SEED_RESET_PASSWORD=1).
// Keeps manual `npm run seed` working; does NOT log plaintext passwords in production.
if (process.env.SEED_ALLOW_PRODUCTION === "1") {
  try {
    console.log("[server] SEED_ALLOW_PRODUCTION=1 — running startup investigator seed (idempotent)...");
    const { seedInvestigator } = await import("./seedInvestigator.js");
    const r = await seedInvestigator();
    if (r?.created) console.log(`[server] Startup seed created ${r.email} (id=${r.id})`);
    else if (r?.exists) console.log(`[server] Startup seed ready ${r.email} (id=${r.id})`);
  } catch (e) {
    console.error("[server] Startup seed failed (will not block server):", e.message);
  }
} else {
  console.log("[server] Startup seed skipped (set SEED_ALLOW_PRODUCTION=1 to enable demo investigator)");
}

// Demo dataset bootstrap — ONLY when LOAD_DEMO_DATA=1 and accounts==0 (one-time)
// Reuses data/synthetic/*.csv + ml/run_pipeline.py fallback to data/processed/*.csv
// Never deletes when accounts>0; safe for concurrent restarts.
if (process.env.LOAD_DEMO_DATA === "1") {
  try {
    const { runDemoBootstrap } = await import("./demoBootstrap.js");
    await runDemoBootstrap();
  } catch (e) {
    console.error("[demo] Demo bootstrap failed (will not block server):", e.message);
  }
} else {
  console.log("[demo] Demo bootstrap skipped (set LOAD_DEMO_DATA=1 to enable one-time synthetic load)");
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
