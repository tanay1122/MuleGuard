# MuleGuard — Deployment Guide

Target architecture (no Docker, no extra services):

```
GitHub
  ├───────────────┐
  ↓               ↓
Vercel           Render
React/Vite       Express API (Node 18+)
  |                |
  └──── /api ──────┘
                    ↓
              PostgreSQL (Render / Neon / Supabase)
```

Python ML pipeline remains offline/batch: `generate_data → load_data → run_pipeline` populates Postgres. The API only reads Postgres.

---

## 1. Architecture

| Layer | Host | Build | Output | Health |
|-------|------|-------|--------|--------|
| Frontend | Vercel | `npm run build` | `frontend/dist` | `/` (SPA) |
| Backend | Render Web Service | `npm install` | `node src/server.js` | `GET /api/health` |
| DB | Render PostgreSQL / Neon / local | `psql -f db/schema.sql` | Postgres 15+ | `SELECT 1` |

---

## 2. Database Setup

### 2.1 Create database

**Render / managed provider:** Create a PostgreSQL service (e.g., Render PostgreSQL). Note the `DATABASE_URL` (External URL). It will look like `postgresql://user:pass@host/db?sslmode=require`.

**Local:** `psql -U postgres -h localhost -c "CREATE DATABASE muleguard;"`

### 2.2 Initialize schema

Schema is idempotent (`CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`):

```bash
# Any environment where DATABASE_URL is set
psql "$DATABASE_URL" -f db/schema.sql
# or
python ml/load_data.py  # also applies schema then loads CSVs
# or (backend auto-init on startup also does this)
npm --prefix backend run db:init
```

Tables: `accounts`, `transactions` (5,184 rows synthetic), `account_features` (14 cols), `risk_scores` (ML+rules+graph), `investigators`.

> **Production auto-init (new):** Since this fix, the backend runs `initDb()` on startup (`backend/src/db.js` → `backend/src/server.js`) which loads `db/schema.sql` via `fs` + `pool.query()`. It is **fully idempotent**, **never DROP/TRUNCATE**, and safe for concurrent instances (Postgres `IF NOT EXISTS`). An empty Render Postgres is therefore self-healing on next deploy/restart — no manual `psql` required for the 5 tables. The file is resolved via multiple candidates (`../../db/schema.sql` → `db/schema.sql`) so it works both locally and when Render `Root Directory=backend`. If `schema.sql` is not found, the server logs `[db] schema.sql not found` and still starts (health stays 200) so you can still apply it manually.

### 2.3 Load data (production initial load)

On a machine with `DATABASE_URL` pointed at **production** DB:

```bash
pip install -r ml/requirements.txt
python ml/generate_data.py      # writes data/synthetic/*.csv (deterministic seed 42)
python ml/load_data.py          # applies schema + loads accounts/transactions
python ml/run_pipeline.py       # features → IsolationForest → rules → graph → risk → Postgres
```

Verify: `psql "$DATABASE_URL" -c "SELECT COUNT(*) FROM accounts; SELECT risk_level, COUNT(*) FROM risk_scores GROUP BY risk_level;"`

### 2.4 Seed investigator (first login)

**Manual (local or Render Shell if available):**

```bash
# Backend host must have DATABASE_URL and JWT vars set
cd backend
# Set explicitly; in production requires SEED_ALLOW_PRODUCTION=1
SEED_ALLOW_PRODUCTION=1 SEED_INVESTIGATOR_EMAIL=lead@yourorg.com SEED_INVESTIGATOR_PASSWORD='<strong-16+>' SEED_INVESTIGATOR_NAME='Lead Investigator' npm run seed
# Or via Render shell: same env
```

**Automatic (Render Free — no Shell, hackathon demo):**

Since `backend/src/server.js` now runs `initDb()` then optionally `seedInvestigator()` on startup, you can auto-seed without Shell by setting in **Render → Environment**:

```
SEED_ALLOW_PRODUCTION=1
SEED_INVESTIGATOR_EMAIL=investigator@muleguard.local
SEED_INVESTIGATOR_PASSWORD=MuleGuard123!   # demo only — override with strong value
SEED_INVESTIGATOR_NAME=Lead Investigator
SEED_INVESTIGATOR_ROLE=investigator
```

On next deploy/restart the server logs:
```
[db] Schema initialization complete (idempotent)
[server] SEED_ALLOW_PRODUCTION=1 — running startup investigator seed (idempotent)...
[seed] Created investigator: investigator@muleguard.local (id=1, role=investigator)
```
The seed is **idempotent**: if the account already exists it does **nothing** (does not overwrite password) unless `SEED_RESET_PASSWORD=1`. No plaintext password is logged in `NODE_ENV=production`. Manual `npm run seed` remains the source of truth (`backend/src/seedInvestigator.js`).

`backend/src/seedInvestigator.js` is idempotent; use `SEED_RESET_PASSWORD=1` to rotate.

---

## 3. Backend — Render

### Service Type
Web Service (Node)

### Root Directory
`backend`

### Build Command
```
npm install
```

### Start Command
```
npm start   # → node src/server.js  (binds $PORT on 0.0.0.0)
```

### Health Check
Path: `/api/health` (public, no auth, cheap `SELECT 1`)
Expected: `200 { status:"ok", database:"connected" }`

### Environment Variables (Render Dashboard → Environment)

| Var | Required | Example (prod) | Notes |
|-----|----------|----------------|-------|
| `DATABASE_URL` | **yes** | `postgresql://user:pass@host/db?sslmode=require` | Render external URL; include `sslmode` or set `DB_SSL=true` |
| `FRONTEND_ORIGIN` | **yes** | `https://muleguard.vercel.app` | Comma-separated for multi: `https://app.vercel.app,http://localhost:5173` |
| `JWT_SECRET` | **yes** | `openssl rand -hex 48` (≥32 chars) | Never commit; `requireJwtSecret()` throws 500 if missing/short |
| `JWT_EXPIRES_IN` | no | `8h` | default 8h |
| `BCRYPT_ROUNDS` | no | `12` | default 12 |
| `NODE_ENV` | yes (prod) | `production` | Enables DB SSL auto-detect for Render/Neon hosts |
| `PORT` | auto | injected by Render | `BACKEND_PORT` overrides locally; do not set manually on Render |
| `DB_SSL` | conditional | `true` | Set if provider requires SSL but URL lacks flag |
| `PGSSLMODE` | conditional | `require` | Alternative to DB_SSL |
| `SEED_ALLOW_PRODUCTION` | demo prod | `1` | Enables **automatic** startup seed (idempotent). Without it, seed is blocked in `production`. |
| `SEED_INVESTIGATOR_EMAIL` | demo prod | `investigator@muleguard.local` | Override for auto/manual seed |
| `SEED_INVESTIGATOR_PASSWORD` | demo prod | `MuleGuard123!` | **Demo only** — set strong value in Render; never logged in prod |
| `SEED_INVESTIGATOR_NAME` | no | `Lead Investigator` |  |
| `SEED_INVESTIGATOR_ROLE` | no | `investigator` | `investigator`/`analyst`/`admin` |
| `SEED_RESET_PASSWORD` | no | `1` | If set, startup seed overwrites existing password (otherwise never) |
| `LOAD_DEMO_DATA` | demo prod | `1` | **One-time** synthetic bootstrap: when `accounts==0` loads `data/synthetic/*.csv` then runs `ml/run_pipeline.py` (fallback to `data/processed/*.csv`). Skipped if `accounts>0` or not `1`. Remove after first successful init. |

**Do not set** `VITE_*` on backend; never set `DATABASE_URL` without `sslmode` on managed hosts without `DB_SSL`.

### Logs to expect on boot
```
[db] Initializing schema from /opt/render/project/src/db/schema.sql ...
[db] Schema initialization complete (idempotent)
[server] Startup seed skipped (set SEED_ALLOW_PRODUCTION=1 to enable demo investigator)
MuleGuard backend listening on http://0.0.0.0:10000 (PORT=10000, NODE_ENV=production)
```
With `SEED_ALLOW_PRODUCTION=1`:
```
[server] SEED_ALLOW_PRODUCTION=1 — running startup investigator seed (idempotent)...
[seed] Created investigator: investigator@muleguard.local (id=1, role=investigator)
# or on second boot:
[seed] Investigator already exists: investigator@muleguard.local (id=1, role=investigator)
# with SEED_RESET_PASSWORD=1:
[seed] Password/name/role updated for investigator@muleguard.local
```
If you see `[db] schema.sql not found`, the DB was not initialized — run `psql "$DATABASE_URL" -f db/schema.sql` manually.

---

## 4. Frontend — Vercel

### Framework
Vite (auto-detected)

### Root Directory
`frontend`

### Build Command
```
npm run build
```

### Output Directory
```
dist
```

### Install Command
```
npm install
```

### Environment Variable

| Var | Required | Example | Notes |
|-----|----------|---------|-------|
| `VITE_API_URL` | **yes** (prod) | `https://muleguard-api.onrender.com/api` | Full HTTPS backend + `/api`. `VITE_*` are **public** — never put secrets here. |

Local dev: leave `VITE_API_URL` empty to use Vite proxy (`/api` → `http://localhost:4000`).

### SPA Routing
`frontend/vercel.json` rewrites all routes to `index.html`:

```json
{ "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }] }
```

This makes direct refresh on `/login`, `/dashboard`, `/accounts/M0003`, `/graph/M0010` work (otherwise Vercel returns 404).

---

## 5. CORS

Backend `src/config.js` parses `FRONTEND_ORIGIN` as comma-separated; `src/app.js` uses:

```js
cors({
  origin(origin, cb) {
    if (!origin) return cb(null, true); // curl/health/same-origin
    if (allowedOrigins.includes(origin)) return cb(null, true);
    if (nodeEnv !== "production" && origin.startsWith("http://localhost:")) return cb(null, true);
    cb(new Error("CORS: origin not allowed"));
  }
})
```

- **Do not use** `origin: "*"` for authenticated APIs.
- Set `FRONTEND_ORIGIN` to the **exact** Vercel URL (including `https://`). For local+prod dev add both comma-separated.
- Error for unknown origin returns `403 Forbidden: origin not allowed` (handled in `errorHandler`).

---

## 6. JWT

- Secret: `JWT_SECRET` env only, `requireJwtSecret()` enforces ≥32 chars, payload `{ sub,email,role }`, expiry `JWT_EXPIRES_IN`.
- Passwords: `bcryptjs` 12 rounds, `LOWER(email)` unique index, generic `401 Invalid email or password`.
- Routes: public `/api/health`, `/api/auth/login`, `/api/auth/logout`; protected `/api/stats`, `/api/accounts*`, `/api/graph*` via `auth` middleware + `Bearer` header.
- Frontend: `localStorage` + `AuthContext` + central `401` handler (`muleguard:unauthorized` → redirect `/login`).

---

## 7. Database SSL

`src/db.js` enables `ssl: { rejectUnauthorized: false }` when `config.dbSsl` is true.

`config.dbSsl` is true if:
- `DB_SSL=true` or `PGSSLMODE=require`, OR
- `NODE_ENV=production` and URL contains `render.com`/`neon.tech`/`supabase`/`amazonaws`/`sslmode=require`.

Local dev (`NODE_ENV=development`, localhost URL) → **no SSL**, no change.

---

## 8. Testing Production

### Health
```bash
curl https://<backend>/api/health
# { status:"ok", database:"connected" }
```

### Auth
```bash
curl -X POST https://<backend>/api/auth/login -H "Content-Type: application/json" -d '{"email":"lead@yourorg.com","password":"..."}'
# { token, user }
TOKEN=...
curl https://<backend>/api/auth/me -H "Authorization: Bearer $TOKEN"
curl -X POST https://<backend>/api/auth/logout
```

### Full workflow (authenticated)
```
Open https://<frontend> → /login → login → Dashboard (stats) → Risk Queue → /accounts/M0003 → risk/reasons/features → transactions (Newest/Oldest) → connected → /graph/M0003 (Network/Money Flow, depth 1-3) → Trace M0021→C0139 → Dashboard → Logout → /login (protected redirect)
```

Verify via Vercel preview + Render logs + DB `SELECT risk_level, COUNT(*) FROM risk_scores`.

---

## 9. Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| `500 JWT_SECRET missing` on login | `JWT_SECRET` not set or <32 chars on Render | Set strong 48-byte hex in Render env, redeploy |
| `CORS error` in browser console | `FRONTEND_ORIGIN` mismatch | Set to exact Vercel URL (`https://...vercel.app`), redeploy backend |
| `502 / 500 database disconnected` | `DATABASE_URL` wrong or SSL missing | Use External URL, add `?sslmode=require` or `DB_SSL=true`, test `psql "$DATABASE_URL" -c "SELECT 1"` |
| `500 relation "investigators" does not exist (42P01)` | Production DB never had `db/schema.sql` applied (health is 200 but schema empty) | Fixed by auto-init on startup (redeploy backend) **or** manual `psql "$DATABASE_URL" -f db/schema.sql` then `SEED_ALLOW_PRODUCTION=1 npm --prefix backend run seed`. Verify `\dt` shows 5 tables. |
| Frontend `Unable to connect` | `VITE_API_URL` not set or wrong | Set `https://<backend>/api` in Vercel env, **rebuild** (Vite embeds at build time) |
| Direct `/accounts/...` refresh → Vercel 404 | Missing `vercel.json` rewrite | Ensure `frontend/vercel.json` exists and Root Directory is `frontend` |
| `401` after login refresh | Token not attached or expired | Check `localStorage muleguard_token`, `JWT_EXPIRES_IN`, clock skew |
| Seed refused in production | `SEED_ALLOW_PRODUCTION` not set | Add `SEED_ALLOW_PRODUCTION=1` + explicit email/password env when seeding |
| Local still broken after prod changes | Env leftover `NODE_ENV=production` locally | Unset `NODE_ENV` or set `development`; keep `DATABASE_URL` localhost |

---

## 10. Local Development (must still work)

```bash
cp .env.example .env  # fill DATABASE_URL=postgresql://postgres:postgres@localhost:5432/muleguard
psql -U postgres -c "CREATE DATABASE muleguard;"
python ml/generate_data.py && python ml/load_data.py && python ml/run_pipeline.py
cd backend && npm install && npm run seed && npm run dev  # http://localhost:4000/api/health
cd frontend && npm install && npm run dev  # http://localhost:5173 (proxy /api)
```

`DATABASE_URL` localhost + `FRONTEND_ORIGIN=http://localhost:5173` + no `VITE_API_URL` (uses proxy) → no SSL.

---

## 11. Security Checklist (before deploy)

- [ ] `git status` shows no `.env` tracked; `git ls-files | grep env` only shows `*.env.example`
- [ ] `.gitignore` ignores `.env`, `.env.local`, `.env.production`, `node_modules/`, `dist/`
- [ ] `JWT_SECRET` ≥32 chars, from env only, not in repo
- [ ] `DATABASE_URL` from env only
- [ ] `VITE_API_URL` is public URL only, no secrets
- [ ] CORS is not `*`
- [ ] Health `/api/health` does not leak `e.message`/`stack`
- [ ] `errorHandler` returns generic 500

---

## 12. Render + Vercel Step-by-Step

**Render PostgreSQL**
1. Dashboard → New → PostgreSQL → name `muleguard-db` → Create → copy External `DATABASE_URL`.

**Render Web Service**
1. New → Web Service → connect GitHub repo → Root Directory `backend` → Runtime Node → Build `npm install` → Start `npm start` → Health Check `/api/health` → Add env vars (see §3) → Deploy → note URL `https://muleguard-api.onrender.com`.

**Initialize DB (once — now auto on startup, manual still works)**
1. **Schema:** On next Render deploy, `initDb()` auto-applies `db/schema.sql` (idempotent). Or manual: `psql "$DATABASE_URL" -f db/schema.sql` / `npm --prefix backend run db:init` / `python ml/load_data.py`.
2. **Demo data (one-time, Render Free):** Set `LOAD_DEMO_DATA=1` in Render env (with `SEED_ALLOW_PRODUCTION=1`). On next deploy, startup checks `SELECT COUNT(*) FROM accounts` — **only if 0**, loads `data/synthetic/accounts.csv` (425) + `transactions.csv` (5184) then runs `ml/run_pipeline.py` (or fallback `data/processed/*.csv`) to populate `account_features` + `risk_scores`. Logs: `[demo] Production database is empty; loading synthetic dataset...` → `[demo] Accounts loaded: 425` → `[demo] Transactions loaded: 5184` → `[demo] ML pipeline completed`. **Remove `LOAD_DEMO_DATA` after first success** — subsequent restarts log `[demo] Existing data detected; skipping demo bootstrap` and never delete. Manual alternative (no env): `DATABASE_URL=<prod> python ml/load_data.py && DATABASE_URL=<prod> python ml/run_pipeline.py`.
3. **Seed:** **Automatic** if Render env has `SEED_ALLOW_PRODUCTION=1` (+ optional `SEED_INVESTIGATOR_*`) — seeded on startup (after schema). Or manual: `SEED_ALLOW_PRODUCTION=1 DATABASE_URL=... npm --prefix backend run seed`. Idempotent; existing account never overwritten unless `SEED_RESET_PASSWORD=1`.

**Vercel**
1. New Project → Import GitHub → Root Directory `frontend` → Framework Vite → Build `npm run build` → Output `dist` → Env `VITE_API_URL=https://<render-api>/api` → Deploy.
2. After frontend URL known, update Render `FRONTEND_ORIGIN=https://<vercel-url>` and redeploy backend.

**Verify** §8 checklist end-to-end.

