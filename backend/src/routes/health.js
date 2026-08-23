import { Router } from "express";
import { checkDb } from "../db.js";
const router = Router();
router.get("/", async (req, res) => {
  try {
    await checkDb();
    res.json({ status: "ok", database: "connected", timestamp: new Date().toISOString() });
  } catch (e) {
    // Do not leak internal error details (connection string, stack) to clients
    console.error("[health] DB check failed:", e.message);
    res.status(500).json({ status: "error", database: "disconnected", error: "Database unavailable" });
  }
});
export default router;
