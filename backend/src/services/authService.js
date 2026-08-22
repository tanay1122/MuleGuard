import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { pool } from "../db.js";
import { config, requireJwtSecret } from "../config.js";

export async function findByEmail(email) {
  const res = await pool.query("SELECT id, name, email, password_hash, role, created_at, updated_at FROM investigators WHERE LOWER(email) = LOWER($1)", [email]);
  return res.rows[0] || null;
}

export async function findById(id) {
  const res = await pool.query("SELECT id, name, email, role, created_at, updated_at FROM investigators WHERE id = $1", [id]);
  return res.rows[0] || null;
}

export async function verifyPassword(plain, hash) {
  return bcrypt.compare(plain, hash);
}

export function hashPassword(plain) {
  return bcrypt.hash(plain, config.bcryptRounds);
}

export function signToken(user) {
  const secret = requireJwtSecret();
  const payload = {
    sub: user.id,
    email: user.email,
    role: user.role,
  };
  return jwt.sign(payload, secret, { expiresIn: config.jwtExpiresIn });
}

export async function authenticate(email, password) {
  // Input validation should be handled by caller, but extra guard
  if (!email || !password) {
    throw Object.assign(new Error("Email and password are required"), { status: 400 });
  }
  const investigator = await findByEmail(email);
  if (!investigator) {
    // Generic message to avoid user enumeration
    throw Object.assign(new Error("Invalid email or password"), { status: 401 });
  }
  const ok = await verifyPassword(password, investigator.password_hash);
  if (!ok) {
    throw Object.assign(new Error("Invalid email or password"), { status: 401 });
  }
  const token = signToken(investigator);
  // Return sanitized user
  const user = {
    id: investigator.id,
    name: investigator.name,
    email: investigator.email,
    role: investigator.role,
  };
  return { token, user };
}
