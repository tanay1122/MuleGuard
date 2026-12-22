import jwt from "jsonwebtoken";
import { config, requireJwtSecret } from "../config.js";
import { pool } from "../db.js";

/**
 * JWT authentication middleware - stateless verification.
 * Flow: Authorization: Bearer <token> -> verify signature/exp -> attach req.user
 */
export async function auth(req, res, next) {
  const header = req.headers.authorization;
  if (!header) {
    return res.status(401).json({ error: "Unauthorized: authentication required" });
  }
  const parts = header.split(" ");
  if (parts.length !== 2 || parts[0] !== "Bearer") {
    return res.status(401).json({ error: "Unauthorized: malformed token" });
  }
  const token = parts[1];
  if (!token) {
    return res.status(401).json({ error: "Unauthorized: malformed token" });
  }

  let payload;
  try {
    const secret = requireJwtSecret();
    payload = jwt.verify(token, secret);
  } catch (e) {
    if (e.name === "TokenExpiredError") {
      return res.status(401).json({ error: "Unauthorized: token expired" });
    }
    if (e.name === "JsonWebTokenError") {
      return res.status(401).json({ error: "Unauthorized: invalid token" });
    }
    if (e.status >= 500) {
      return res.status(e.status).json({ error: e.message });
    }
    return res.status(401).json({ error: "Unauthorized: invalid token" });
  }

  // Minimal payload checks
  if (!payload.sub || !payload.email) {
    return res.status(401).json({ error: "Unauthorized: invalid token payload" });
  }

  // Verify user still exists (handles deleted/disabled accounts). Using parameterized query.
  try {
    const result = await pool.query("SELECT id, name, email, role FROM investigators WHERE id = $1", [payload.sub]);
    if (result.rows.length === 0) {
      return res.status(401).json({ error: "Unauthorized: user no longer exists" });
    }
    const dbUser = result.rows[0];
    // Attach normalized user - trust DB for canonical values
    req.user = {
      id: dbUser.id,
      name: dbUser.name,
      email: dbUser.email,
      role: dbUser.role,
    };
    // Also keep raw payload role for reference if needed
    req.tokenPayload = payload;
    next();
  } catch (dbErr) {
    console.error("auth middleware DB check failed:", dbErr);
    return res.status(500).json({ error: "Internal server error" });
  }
}

/**
 * Optional role check - extensible for admin/analyst/investigator
 * usage: authorize("admin", "investigator")
 */
export function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: "Unauthorized: authentication required" });
    }
    if (allowedRoles.length && !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: "Forbidden: insufficient role" });
    }
    next();
  };
}
