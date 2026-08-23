import app from "./app.js";
import { config } from "./config.js";
import { pool } from "./db.js";

const HOST = process.env.HOST || "0.0.0.0";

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
