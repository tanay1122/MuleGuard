import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
dotenv.config();
export const config = {
  port: parseInt(process.env.BACKEND_PORT || process.env.PORT || "4000", 10),
  dbUrl: process.env.DATABASE_URL || "postgresql://postgres:postgres@localhost:5432/muleguard",
  frontendOrigin: process.env.FRONTEND_ORIGIN || "http://localhost:5173",
  jwtSecret: process.env.JWT_SECRET || "",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "8h",
  bcryptRounds: parseInt(process.env.BCRYPT_ROUNDS || "12", 10),
};

export function requireJwtSecret() {
  if (!config.jwtSecret || config.jwtSecret.length < 32) {
    throw Object.assign(
      new Error(
        "JWT_SECRET is missing or too short. Set a strong JWT_SECRET (>=32 chars) in .env. See .env.example."
      ),
      { status: 500 }
    );
  }
  return config.jwtSecret;
}
