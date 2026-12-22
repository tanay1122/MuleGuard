import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Load root .env first, then backend/.env then process env overrides (Render injects env)
// Order: ../../.env (root) -> ./.env (backend) -> process.env already set wins
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
dotenv.config({ path: path.resolve(__dirname, "../.env") });
dotenv.config();

const rawOrigin = process.env.FRONTEND_ORIGIN || "http://localhost:5173";
const allowedOrigins = rawOrigin
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

export const config = {
  port: parseInt(process.env.BACKEND_PORT || process.env.PORT || "4000", 10),
  dbUrl: process.env.DATABASE_URL || "postgresql://postgres:postgres@localhost:5432/muleguard",
  frontendOrigin: rawOrigin,
  allowedOrigins,
  dbSsl: (() => {
    // Env-aware SSL: enable if explicitly requested or in production with managed DB
    if (process.env.DB_SSL === "true" || process.env.PGSSLMODE === "require") return true;
    if (process.env.NODE_ENV === "production") {
      const url = (process.env.DATABASE_URL || "").toLowerCase();
      // Common managed hosts require SSL (Render, Neon, Supabase pooler, AWS RDS)
      if (url.includes("render.com") || url.includes("neon.tech") || url.includes("supabase") || url.includes("amazonaws.com") || url.includes("sslmode=require")) return true;
    }
    return false;
  })(),
  jwtSecret: process.env.JWT_SECRET || "",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "8h",
  bcryptRounds: parseInt(process.env.BCRYPT_ROUNDS || "12", 10),
  nodeEnv: process.env.NODE_ENV || "development",
};

export function requireJwtSecret() {
  if (!config.jwtSecret || config.jwtSecret.length < 32) {
    const err = new Error(
      "Authentication is misconfigured on the server: JWT_SECRET is missing or shorter than 32 characters. Set JWT_SECRET in the server environment and restart."
    );
    // 503 so errorHandler surfaces this actionable (non-sensitive) configuration
    // error instead of masking it behind the generic "Internal server error".
    err.status = 503;
    err.code = "JWT_SECRET_INVALID";
    throw err;
  }
  return config.jwtSecret;
}
