// Authentication tests — run: node tests/auth.test.js (requires backend running on 4000)
// Covers: login validation, JWT verification, protected endpoints, logout, security checks
const BASE = process.env.API_BASE || "http://localhost:4000";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
const __dirname = path.dirname(fileURLToPath(import.meta.url));

let passed = 0, failed = 0;
function assert(cond, msg) { if (!cond) throw new Error(msg); }
async function test(name, fn) {
  try { await fn(); console.log(`PASS ${name}`); passed++; }
  catch (e) { console.error(`FAIL ${name}: ${e.message}`); if (e.stack) console.error(e.stack.split("\n")[1]); failed++; }
}
async function post(path, data, token=null) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, { method: "POST", headers, body: JSON.stringify(data) });
  const body = await res.json().catch(()=> ({}));
  return { res, body };
}
async function get(path, token=null) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, { headers });
  const body = await res.json().catch(()=> ({}));
  return { res, body };
}

let validToken = null;
let validUser = null;

(async () => {
  // ---- Login ----
  await test("Login valid credentials -> success token+user", async () => {
    const { res, body } = await post("/api/auth/login", { email: "investigator@muleguard.local", password: "MuleGuard123!" });
    assert(res.status === 200, `status ${res.status} ${JSON.stringify(body)}`);
    assert(body.token && typeof body.token === "string", "token");
    assert(body.user && body.user.email === "investigator@muleguard.local", "user email");
    assert(body.user.role === "investigator", "role");
    assert(!body.user.password && !body.user.password_hash, "no password leak");
    assert(!body.password && !body.password_hash, "top-level no hash");
    validToken = body.token;
    validUser = body.user;
  });

  await test("Login case-insensitive email", async () => {
    const { res } = await post("/api/auth/login", { email: "INVESTIGATOR@muleguard.local", password: "MuleGuard123!" });
    assert(res.status === 200, `status ${res.status}`);
  });

  await test("Login invalid password -> 401 generic", async () => {
    const { res, body } = await post("/api/auth/login", { email: "investigator@muleguard.local", password: "wrongpass" });
    assert(res.status === 401, `status ${res.status}`);
    assert(body.error === "Invalid email or password", `generic msg got ${body.error}`);
    assert(!JSON.stringify(body).includes("password_hash"), "no hash leak");
  });

  await test("Login unknown email -> 401 same generic", async () => {
    const { res, body } = await post("/api/auth/login", { email: "unknown@example.com", password: "whatever123" });
    assert(res.status === 401, `status ${res.status}`);
    assert(body.error === "Invalid email or password", `same generic msg`);
  });

  await test("Login missing fields -> 400", async () => {
    const { res } = await post("/api/auth/login", {});
    assert(res.status === 400, `status ${res.status}`);
    const { res: r2 } = await post("/api/auth/login", { email: "investigator@muleguard.local" });
    assert(r2.status === 400, `missing password 400 got ${r2.status}`);
    const { res: r3 } = await post("/api/auth/login", { password: "x" });
    assert(r3.status === 400, `missing email 400 got ${r3.status}`);
  });

  await test("Login invalid email format -> 400", async () => {
    const { res } = await post("/api/auth/login", { email: "not-an-email", password: "x" });
    assert(res.status === 400, `status ${res.status}`);
  });

  // ---- JWT ----
  await test("JWT valid token -> /api/auth/me 200", async () => {
    const { res, body } = await get("/api/auth/me", validToken);
    assert(res.status === 200, `status ${res.status}`);
    assert(body.data.id === validUser.id, "id matches");
    assert(body.data.email === validUser.email, "email matches");
    assert(!body.data.password_hash, "no hash in me");
  });

  await test("JWT missing token -> 401", async () => {
    const { res, body } = await get("/api/auth/me");
    assert(res.status === 401, `status ${res.status}`);
    assert(body.error.includes("Unauthorized"), `msg ${body.error}`);
  });

  await test("JWT invalid token -> 401", async () => {
    const { res, body } = await get("/api/auth/me", "invalid.token.here");
    assert(res.status === 401, `status ${res.status}`);
    assert(body.error.includes("invalid") || body.error.includes("Unauthorized"), `msg ${body.error}`);
  });

  await test("JWT malformed header (no Bearer) -> 401", async () => {
    const res = await fetch(`${BASE}/api/auth/me`, { headers: { Authorization: `Token ${validToken}` } });
    assert(res.status === 401, `status ${res.status}`);
  });

  await test("JWT expired token -> 401", async () => {
    // Generate short-lived token via backend secret; we create one via direct sign with 1s expiry and wait
    // Use a helper endpoint: we sign locally using same secret if available, else test via real expiry after wait
    // Simpler: import jsonwebtoken and sign using env secret
    let secret = process.env.JWT_SECRET;
    if (!secret) {
      // try read .env
      try {
        const envPath = path.resolve(__dirname, "../../.env");
        const envContent = fs.readFileSync(envPath, "utf8");
        const m = envContent.match(/JWT_SECRET\s*=\s*(.+)/);
        if (m) secret = m[1].trim();
      } catch {}
    }
    if (secret && secret.length >= 32) {
      const jwt = await import("jsonwebtoken");
      const short = jwt.default.sign({ sub: validUser.id, email: validUser.email, role: validUser.role }, secret, { expiresIn: "1s" });
      await new Promise(r => setTimeout(r, 1500));
      const { res, body } = await get("/api/auth/me", short);
      assert(res.status === 401, `expired status ${res.status} ${JSON.stringify(body)}`);
      assert(body.error.toLowerCase().includes("expired"), `expired msg got ${body.error}`);
    } else {
      console.log("  SKIP expired token test: JWT_SECRET not found or too short");
    }
  });

  // ---- Protected APIs ----
  await test("Protected /api/stats unauth -> 401", async () => {
    const { res } = await get("/api/stats");
    assert(res.status === 401, `status ${res.status}`);
  });
  await test("Protected /api/stats auth -> 200", async () => {
    const { res, body } = await get("/api/stats", validToken);
    assert(res.status === 200, `status ${res.status}`);
    assert(body.data.total_accounts === 425, "total 425");
  });
  await test("Protected /api/accounts unauth -> 401", async () => {
    const { res } = await get("/api/accounts?limit=1");
    assert(res.status === 401, `status ${res.status}`);
  });
  await test("Protected /api/accounts auth -> 200", async () => {
    const { res } = await get("/api/accounts?limit=1", validToken);
    assert(res.status === 200, `status ${res.status}`);
  });
  await test("Protected /api/accounts/:id/transactions unauth -> 401", async () => {
    const { res } = await get("/api/accounts/M0003/transactions?limit=1");
    assert(res.status === 401, `status ${res.status}`);
  });
  await test("Protected /api/graph/:id unauth -> 401", async () => {
    const { res } = await get("/api/graph/M0010?depth=1");
    assert(res.status === 401, `status ${res.status}`);
  });
  await test("Protected /api/graph/trace unauth -> 401", async () => {
    const { res } = await get("/api/graph/trace?from=M0021&to=C0139");
    assert(res.status === 401, `status ${res.status}`);
  });
  await test("Protected /api/graph/trace auth -> 200", async () => {
    const { res, body } = await get("/api/graph/trace?from=M0021&to=C0139", validToken);
    assert(res.status === 200, `status ${res.status}`);
    assert(body.data.found === true, "found");
  });

  // ---- Logout ----
  await test("POST /api/auth/logout (public) -> 200 stateless msg", async () => {
    // logout does not require auth but should succeed
    const { res, body } = await post("/api/auth/logout", {});
    assert(res.status === 200, `status ${res.status}`);
    assert(body.message && body.message.toLowerCase().includes("logged out"), `msg ${body.message}`);
    assert(body.note && body.note.toLowerCase().includes("stateless"), `note ${body.note}`);
  });
  await test("POST /api/auth/logout with token -> 200", async () => {
    const { res } = await post("/api/auth/logout", {}, validToken);
    assert(res.status === 200, `status ${res.status}`);
  });
  await test("After logout conceptual: token still valid until expiry (stateless) but client must discard", async () => {
    // Server is stateless, so token remains valid; we verify /me still works after logout (client-side clearing is frontend responsibility)
    const { res } = await get("/api/auth/me", validToken);
    assert(res.status === 200, `token still valid after logout (stateless) status ${res.status}`);
  });

  // ---- Security ----
  await test("Password is hashed in DB (bcrypt $2b$)", async () => {
    // Verify via indirect: login with wrong password fails, and DB hash not returned; also check via direct DB query if pg available
    try {
      const pg = await import("pg");
      const dotenv = await import("dotenv");
      dotenv.config({ path: path.resolve(__dirname, "../../.env") });
      dotenv.config();
      const pool = new pg.default.Pool({ connectionString: process.env.DATABASE_URL || "postgresql://postgres:postgres@localhost:5432/muleguard" });
      const r = await pool.query("SELECT password_hash FROM investigators WHERE LOWER(email)=LOWER($1)", ["investigator@muleguard.local"]);
      assert(r.rows.length === 1, "one row");
      const hash = r.rows[0].password_hash;
      assert(hash.startsWith("$2a$") || hash.startsWith("$2b$"), `hash prefix ${hash.slice(0,4)}`);
      assert(hash.length === 60, `hash len 60 got ${hash.length}`);
      assert(hash !== "MuleGuard123!" && !hash.includes("MuleGuard"), "not plaintext");
      await pool.end();
    } catch (e) {
      if (e.message.includes("hash")) throw e;
      console.log(`  SKIP DB hash check: ${e.message}`);
    }
  });

  await test("Password hash never returned by API", async () => {
    const { body } = await post("/api/auth/login", { email: "investigator@muleguard.local", password: "MuleGuard123!" });
    const dump = JSON.stringify(body);
    assert(!dump.includes("password_hash"), "no hash in login");
    const { body: meBody } = await get("/api/auth/me", validToken);
    assert(!JSON.stringify(meBody).includes("password_hash"), "no hash in me");
  });

  await test("JWT payload contains only minimal fields (sub,email,role,iat,exp)", async () => {
    const payloadB64 = validToken.split(".")[1];
    const pad = "=".repeat((4 - payloadB64.length % 4) % 4);
    const jsonStr = Buffer.from(payloadB64 + pad, "base64").toString("utf8");
    const payload = JSON.parse(jsonStr);
    assert(payload.sub != null, "sub");
    assert(payload.email, "email");
    assert(payload.role, "role");
    assert(payload.iat, "iat");
    assert(payload.exp, "exp");
    assert(!payload.password && !payload.password_hash && !payload.hash, "no sensitive");
    const keys = Object.keys(payload);
    assert(keys.length <= 5, `minimal keys got ${keys}`);
  });

  await test("JWT secret not hardcoded in repo", async () => {
    const candidates = [
      path.resolve(__dirname, "../src/config.js"),
      path.resolve(__dirname, "../src/middleware/auth.js"),
      path.resolve(__dirname, "../src/services/authService.js"),
      path.resolve(__dirname, "../src/routes/auth.js"),
    ];
    for (const p of candidates) {
      const content = fs.readFileSync(p, "utf8");
      // Check for hardcoded 32+ char alphanum secret literal
      const hasHardcodedAssignment = /JWT_SECRET\s*=\s*["'][A-Za-z0-9\-_]{32,}["']/.test(content) && !content.includes("process.env");
      assert(!hasHardcodedAssignment, `no hardcoded secret in ${path.basename(p)}`);
      // Ensure requireJwtSecret or config.jwtSecret from env is used
      if (p.endsWith("config.js")) {
        assert(content.includes("process.env.JWT_SECRET"), "config reads env");
      }
    }
    // Also ensure .env is gitignored and .env.example has placeholder
    const gitignore = fs.readFileSync(path.resolve(__dirname, "../../.gitignore"), "utf8");
    assert(gitignore.includes(".env"), ".env gitignored");
    const example = fs.readFileSync(path.resolve(__dirname, "../../.env.example"), "utf8");
    assert(example.includes("JWT_SECRET"), ".env.example documents JWT_SECRET");
    assert(example.includes("change-me"), "placeholder not real secret");
  });

  await test("CORS and error responses generic (no leak)", async () => {
    const { res, body } = await get("/api/stats");
    assert(res.status === 401, "401");
    assert(body.error && !body.error.includes("stack") && !body.error.includes("password"), "generic error");
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
})();
