# MuleGuard API

Base URL: `http://localhost:4000`

All success responses are JSON. Collections include `pagination` where applicable. Errors are `{ error: "...", details?: ... }` — never leak SQL, credentials, or stack traces.

## Health

### GET /api/health

Checks API + PostgreSQL connectivity. Does NOT claim ML model loaded (batch pipeline).

**Response 200**
```json
{ "status": "ok", "database": "connected", "timestamp": "2026-08-22T07:07:53.978Z" }
```

**500** if DB disconnected.

---

## Stats

### GET /api/stats

Lightweight aggregate for Dashboard (avoids 5 separate calls). All values from PostgreSQL via `COUNT(*)`, `GROUP BY risk_level`, `ORDER BY final_score DESC LIMIT 10`.

**Response 200**
```json
{
  "data": {
    "total_accounts": 425,
    "risk_distribution": { "LOW": 178, "MEDIUM": 229, "HIGH": 15, "CRITICAL": 3 },
    "top_risk_accounts": [
      { "account_id": "C0073", "name": "Account C0073", "final_score": 86.53, "risk_level": "CRITICAL", "ml_score": 89.57, "rule_score": 80, "graph_score": 89.02, "reasons": ["..."] }
    ]
  }
}
```

**500** on DB failure.

---

## Accounts

### GET /api/accounts

List accounts with risk scores (joined `accounts` + `risk_scores`).

**Query params**
| param | type | default | constraints | description |
|---|---|---|---|---|
| q | string | — | 1-50 chars, optional | Search by account ID or name (ILIKE `%q%`, parameterized, case-insensitive, prefix/contains) |
| sort | string | risk | whitelist: risk, ml_score, rule_score, graph_score, account_id, final_score | `risk` maps to `final_score` |
| order | string | desc | asc/desc | sort direction |
| risk_level | string | — | LOW/MEDIUM/HIGH/CRITICAL | filter |
| limit | int | 50 | 1-100 | pagination |
| offset | int | 0 | >=0 | pagination |

**Success 200**
```json
{
  "data": [
    {
      "account_id": "C0073",
      "name": "Account C0073",
      "type": "personal",
      "created_at": "2026-01-21T00:00:00.000Z",
      "final_score": 86.53,
      "risk_level": "CRITICAL",
      "ml_score": 89.57,
      "rule_score": 80,
      "graph_score": 89.02,
      "reasons": ["High anomaly score (90/100) ...", "High fan-in: 27 ..."]
    }
  ],
  "pagination": { "limit": 50, "offset": 0, "total": 425 }
}
```

**400** invalid sort/order/risk_level/limit/offset.

---

### GET /api/accounts/:id

Full investigator summary.

**Path:** `id` — account ID (e.g. `M0003`)

**Response 200**
```json
{
  "data": {
    "account": { "id": "M0003", "name": "Mule M0003", "type": "personal", "created_at": "..." },
    "risk": { "final_score": 64.5, "risk_level": "HIGH", "ml_score": 100, "rule_score": 45, "graph_score": 36.67, "reasons": ["High anomaly score ..."] },
    "features": { "total_in": 31281.81, "total_out": 0, "cnt_in": 18, "cnt_out": 0, "unique_senders": 18, "unique_receivers": 0, "avg_amount": 1737.88, "max_amount": 2918.32, "tx_count": 18, "inflow_outflow_ratio": 31281.81, "fan_in_score": 18, "fan_out_score": 0, "activity_duration_hours": 1.87, "velocity_per_hour": 9.6429 }
  }
}
```

**404** if account not found.

---

### GET /api/accounts/:id/transactions

Paginated transactions where account is sender or receiver, ordered by timestamp.

**Query params**
| param | default | constraints |
|---|---|---|
| limit | 50 | 1-100 |
| offset | 0 | >=0 |
| order | desc | asc/desc (by timestamp) |
| include_synthetic | false | 1/true to expose `synthetic_label` (is_fraud_label) for evaluation; hidden by default |

**Response 200**
```json
{
  "data": [
    { "id": "T005034", "from_account": "C0126", "to_account": "M0003", "amount": 800.54, "timestamp": "2026-01-20T01:57:00.000Z", "type": "TRANSFER" }
  ],
  "pagination": { "limit": 3, "offset": 0, "total": 18 }
}
```
If `include_synthetic=1`, each item adds `synthetic_label: 0|1` — marked as evaluation-only, not a production fraud indicator.

**404** if account not found. **400** invalid limit/offset/order.

---

### GET /api/accounts/:id/connected

Direct counterparties aggregated.

**Response 200**
```json
{
  "data": {
    "account_id": "M0003",
    "connected": [
      { "account_id": "C0148", "direction": "incoming", "transaction_count": 1, "total_amount": 2918.32, "first_seen": "...", "last_seen": "..." }
    ]
  }
}
```
`direction` is `incoming` (them→you) or `outgoing` (you→them). Aggregated, not per-transaction.

**404** if account not found.

---

## Graph

### GET /api/graph/:id?depth=2

Bounded ego-graph for React Flow. Traversal from root out to `depth` hops (both directions), collapsed edges.

**Query params**
| param | default | constraints |
|---|---|---|
| depth | 2 | 1-3 |

**Response 200**
```json
{
  "data": {
    "root": "M0010",
    "depth": 2,
    "nodes": [ { "id": "M0010", "label": "Mule M0010", "risk_level": "HIGH", "final_score": 67.13 } ],
    "edges": [ { "source": "M0010", "target": "C0062", "transaction_count": 1, "total_amount": 1876.83, "first_seen": "...", "last_seen": "..." } ]
  }
}
```
Direction of money preserved (`source → target`).

**404** if root not found. **400** invalid depth.

---

### GET /api/graph/trace?from=A&to=B&max_depth=4

Directed money-flow path (BFS) between two accounts.

**Query params**
| param | required | default | constraints |
|---|---|---|---|
| from | yes | — | existing account ID |
| to | yes | — | existing account ID |
| max_depth | no | 4 | 1-6 |

**Response 200 (found)**
```json
{
  "data": { "from": "M0021", "to": "C0139", "found": true, "path": [{ "account_id": "M0021" }, { "account_id": "C0329" }, { "account_id": "C0139" }], "transactions": [ { "id": "T005170", "from_account": "M0021", "to_account": "C0329", "amount": 11778.01, "timestamp": "..." }, { "id": "T005171", "from_account": "C0329", "to_account": "C0139", "amount": 11618.9, "timestamp": "..." } ] }
}
```

**Response 200 (not found)**
```json
{ "data": { "from": "M0003", "to": "C0001", "found": false, "path": [], "transactions": [] } }
```

**404** if `from` or `to` account does not exist. **400** missing params or invalid `max_depth`.

---

## Authentication

All investigation endpoints (`/api/stats`, `/api/accounts/*`, `/api/graph/*`) are **protected** and require a valid JWT via `Authorization: Bearer <token>`. Only `/api/health` and `/api/auth/login` / `/api/auth/logout` are public. Unauthenticated requests receive `401 { error: "Unauthorized: ..." }`.

### POST /api/auth/login

Authenticate investigator and obtain JWT.

**Request**
```json
{ "email": "investigator@muleguard.local", "password": "MuleGuard123!" }
```

**Success 200**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": { "id": 1, "name": "Lead Investigator", "email": "investigator@muleguard.local", "role": "investigator" }
}
```

**Errors**
- `400 { error: "Email and password are required" }` — missing fields or invalid email format
- `401 { error: "Invalid email or password" }` — generic to avoid enumeration; never leaks whether email exists

Never returns `password` or `password_hash`. Token payload is minimal: `{ sub: userId, email, role, iat, exp }`.

### GET /api/auth/me

Return currently authenticated investigator. Requires `Authorization: Bearer <token>`.

**Response 200**
```json
{ "data": { "id": 1, "name": "Lead Investigator", "email": "investigator@muleguard.local", "role": "investigator", "created_at": "...", "updated_at": "..." } }
```

**401** if token missing / malformed / expired / signature invalid / user no longer exists.

### POST /api/auth/logout

Stateless logout. Server does **not** destroy JWT (JWT is stateless, no session store). Client must discard token from storage (`localStorage.removeItem("muleguard_token")`) and clear auth state. This endpoint always returns `200` even without a token to avoid `401` loops on the client.

**Response 200**
```json
{ "message": "Logged out successfully. Discard token client-side.", "note": "MuleGuard uses stateless JWT access tokens. Server does not store sessions; logout is client-side token removal. Token remains valid until expiry but client must stop sending it." }
```

### Protected Endpoints

| Endpoint | Auth required |
|---|---|
| `GET /api/health` | **No** — public liveness probe |
| `POST /api/auth/login` | **No** |
| `POST /api/auth/logout` | **No** (succeeds without token) |
| `GET /api/auth/me` | **Yes** |
| `GET /api/stats` | **Yes** |
| `GET /api/accounts` | **Yes** |
| `GET /api/accounts/:id` | **Yes** |
| `GET /api/accounts/:id/transactions` | **Yes** |
| `GET /api/accounts/:id/connected` | **Yes** |
| `GET /api/graph/:id` | **Yes** |
| `GET /api/graph/trace` | **Yes** |

Requests without `Authorization: Bearer <token>` → `401`. Invalid / expired / malformed token → `401` with generic `Unauthorized: ...` (never leaks secret or stack).

### JWT Details

- Secret from `JWT_SECRET` env (≥32 chars, `requireJwtSecret()` fails safe if missing/short)
- Expiry from `JWT_EXPIRES_IN` (default `8h`)
- `jsonwebtoken` verify checks signature + `exp`
- Middleware: extract Bearer → verify → lookup user `SELECT ... WHERE id=$1` → attach `req.user`, or `401`/`403`

## Validation & Errors

- 400 for invalid `limit/offset/sort/order/risk_level/depth/max_depth` or missing required params, or invalid login payload.
- 401 for missing/invalid/expired JWT or invalid login credentials.
- 403 for role insufficient (extensible via `authorize("admin")` middleware).
- 404 for account/path not found.
- 500 for DB failure (never leaks SQL, password, token, or stack).

All DB access uses parameterized queries (`$1`, `ANY($1)`), never interpolates user input. Passwords are `bcryptjs` hashed (`BCRYPT_ROUNDS`, default 12) and never stored or returned in plaintext.

## CORS

`FRONTEND_ORIGIN` env (default `http://localhost:5173`) — `cors({ origin: config.frontendOrigin, allowedHeaders: ["Content-Type","Authorization"] })`. No cookies; `credentials: false` because auth is Bearer token.

## Environment

- `DATABASE_URL` — PostgreSQL connection string
- `BACKEND_PORT` / `PORT` — default 4000
- `FRONTEND_ORIGIN` — Vite origin
- `JWT_SECRET` — **required**, ≥32 chars, random (e.g. `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`)
- `JWT_EXPIRES_IN` — default `8h` (e.g. `1h`, `8h`, `7d`)
- `BCRYPT_ROUNDS` — default `12`
- Seed (dev only): `SEED_INVESTIGATOR_EMAIL`, `SEED_INVESTIGATOR_PASSWORD`, `SEED_INVESTIGATOR_NAME`, `SEED_INVESTIGATOR_ROLE` (+ `SEED_ALLOW_PRODUCTION`, `SEED_RESET_PASSWORD`)

## Example cURL (authenticated)

```bash
# login and capture token
TOKEN=$(curl -s http://localhost:4000/api/auth/login -H "Content-Type: application/json" -d '{"email":"investigator@muleguard.local","password":"MuleGuard123!"}' | node -p "JSON.parse(require('fs').readFileSync(0,'utf8')).token")

curl http://localhost:4000/api/health
curl http://localhost:4000/api/stats -H "Authorization: Bearer $TOKEN"
curl "http://localhost:4000/api/accounts?sort=risk&order=desc&limit=5" -H "Authorization: Bearer $TOKEN"
curl "http://localhost:4000/api/accounts?q=M0003" -H "Authorization: Bearer $TOKEN"
curl http://localhost:4000/api/accounts/M0003 -H "Authorization: Bearer $TOKEN"
curl "http://localhost:4000/api/accounts/M0003/transactions?limit=3&order=desc" -H "Authorization: Bearer $TOKEN"
curl "http://localhost:4000/api/accounts/M0003/transactions?limit=3&order=asc" -H "Authorization: Bearer $TOKEN"
curl http://localhost:4000/api/accounts/M0003/connected -H "Authorization: Bearer $TOKEN"
curl "http://localhost:4000/api/graph/M0010?depth=2" -H "Authorization: Bearer $TOKEN"
curl "http://localhost:4000/api/graph/trace?from=M0021&to=C0139" -H "Authorization: Bearer $TOKEN"
curl http://localhost:4000/api/auth/me -H "Authorization: Bearer $TOKEN"
curl -X POST http://localhost:4000/api/auth/logout
```
