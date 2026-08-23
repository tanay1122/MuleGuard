# MuleGuard

> **AI-assisted financial mule-account detection and investigation platform.**

MuleGuard ingests financial transactions, scores accounts for suspicious behavior using
**unsupervised anomaly detection (Isolation Forest)**, **explainable behavioral rules**, and
**transaction-graph intelligence**, then presents the results to a human investigator through a
React console backed by a PostgreSQL + Express API.

> **Important limitation.** Anomaly detection does **not** equal fraud detection. MuleGuard
> surfaces accounts that behave *unusually* and therefore *require investigation*. It does **not**
> claim that any account is definitively fraudulent, and its scores are **not** probabilities.

---

## Problem

Money-laundering operations recruit "money mules" — people whose accounts are used to receive and
quickly forward illicit funds, keeping the money one step away from the criminals. Mule accounts
sit in the middle of laundering chains and are a high-value target for investigators.

Detecting them matters because:
- They move large volumes through ordinary-looking personal accounts.
- They are numerous and woven into otherwise normal transaction traffic.
- Manual review of every account is impossible at scale.

## Our Solution

MuleGuard is a **triage and investigation aid**, not an automated accusation engine. It:
1. Builds behavioral features for every account.
2. Flags anomalous accounts with an unsupervised model that needs no fraud labels.
3. Explains *why* each account was flagged with human-readable rules.
4. Maps the money-flow graph and scores network structure (chains, cycles, centrality).
5. Combines the three signals into a single risk score with a full reasoning trail.
6. Lets an investigator drill from a dashboard down to individual transactions and money paths.

## Why Mule Accounts Are Difficult to Detect

- **No labels.** In a real bank, confirmed-fraud labels are rare, delayed, and incomplete. A model
  that *requires* labels is impractical at first deployment.
- **They look like normal users.** A mule is often a real person with a normal account that
  suddenly exhibits a burst of unusual activity.
- **They hide in volume.** Mule behavior is a small subset of all accounts and transactions.
- **Structure matters, not just amounts.** Mules participate in fan-in/fan-out patterns, rapid
  draining, layering chains, and circular flows — signals that only appear when you look at the
  *network*, not single accounts.
- **False positives are expensive.** Over-flagging overwhelms investigators; explanations and
  prioritization are essential.

## How MuleGuard Works

```
Synthetic / real transactions
        │
        ▼
PostgreSQL  ── accounts, transactions (labelled only for evaluation, never training)
        │
        ▼
Feature Engineering  ── 14 account-level behavioral features
        │
        ▼
Isolation Forest  ── unsupervised anomaly score  →  ml_score (0–100)
        │
        ▼
Behavioral Rules  ── explainable heuristics        →  rule_score + reasons
        │
        ▼
Graph Intelligence ── NetworkX MultiDiGraph        →  graph_score + reasons
        │
        ▼
Risk Engine  ── weighted combination               →  final_score + risk_level + reasons
        │
        ▼
risk_scores (PostgreSQL)
        │
        ▼
Express REST API  (/api/*)
        │
        ▼
React Investigator Console  (Dashboard · Accounts · Detail · Graph)
        │
        ▼
Human Investigator  (decides, MuleGuard only assists)
```

Every stage is described below.

## Architecture

| Stage | Purpose |
|-------|---------|
| **Data generation / ingestion** | Produce or load accounts + transactions into PostgreSQL. A `is_fraud_label` column exists **only for post-hoc evaluation** and is never fed to the model. |
| **Feature engineering** | Aggregate raw transactions into 14 per-account behavioral features (volumes, counts, counterparties, velocity, ratios). |
| **Isolation Forest** | Unsupervised anomaly detection. Produces `ml_score` (0–100, higher = more anomalous vs peers). |
| **Behavioral rules** | Transparent, tunable heuristics (fan-in, fan-out, velocity, rapid drain, …). Produces `rule_score` + plain-language `reasons`. |
| **Graph intelligence** | Build a directed transaction graph; measure centrality, chains, cycles, connected components. Produces `graph_score` + reasons. |
| **Risk engine** | Combine the three 0–100 signals into `final_score` and a `risk_level`, carrying every reason forward. |
| **Storage** | Persist features and risk scores in PostgreSQL for fast API queries. |
| **API** | Expose stats, accounts, transactions, connected accounts, and graph/trace endpoints over a safe REST API. |
| **Console** | Let investigators explore risk, reasons, transactions, and money-flow paths. |

## Detection Pipeline

The whole pipeline runs as one deterministic command (`python ml/run_pipeline.py`) after data is
loaded:

```
features → Isolation Forest → rules → graph → risk → persist to PostgreSQL
```

### 1. Data

- **425 accounts** (400 normal `C0001…C0400`, 25 synthetic mule `M0001…M0025`).
- **5,184 transactions** (5,000 random normal + 184 synthetic mule-pattern transactions).
- Generated deterministically with **seed 42** (`ml/generate_data.py`).
- Five synthetic mule behavior patterns: **A** high fan-in, **B** high fan-out, **C** rapid drain,
  **D** layering chains, **E** circular flows.
- A `is_fraud_label` flag marks synthetic mule transactions/accounts **for evaluation only**.

### 2. Feature Engineering

`ml/features.py` aggregates each account into **14 features**:

`total_in`, `total_out`, `cnt_in`, `cnt_out`, `unique_senders`, `unique_receivers`,
`avg_amount`, `max_amount`, `tx_count`, `inflow_outflow_ratio`, `fan_in_score`,
`fan_out_score`, `activity_duration_hours`, `velocity_per_hour`.

Zero-division and empty-account cases are handled explicitly (e.g. an idle account has
`velocity = tx_count` and `inflow_outflow_ratio = total_in` when there is no outflow).

### 3. Isolation Forest

`ml/model.py` uses `sklearn.ensemble.IsolationForest`:

- **Unsupervised** — no fraud labels are used during training.
- `contamination=0.08`, `n_estimators=150`, `random_state=42`.
- Inputs are standardized with `StandardScaler`; the `inflow_outflow_ratio` is capped at its 99th
  percentile to limit skew.
- The raw decision-function is inverted (so *higher = more anomalous*) and min-max normalized to
  **`ml_score` 0–100**.

**Why Isolation Forest?** It isolates unusual accounts by recursively partitioning the feature
space; points that are isolated with fewer partitions are considered more anomalous. It needs no
labels, scales well, and is a natural fit for "find the weird accounts" rather than "classify
known fraud." (Simple intuition: a mule that suddenly receives from 18 people and forwards it all
is easy to separate from the normal population.)

**`ml_score` is not a fraud probability** — it is a relative anomaly level within this population.

### 4. Behavioral Rules

`ml/rules.py` applies **10 transparent rules** with fixed thresholds, each contributing points and
a human-readable reason (capped at 100 → `rule_score`). Examples:

- High fan-in (`unique_senders > 15`)
- High transaction velocity (`velocity > 1.0 / h`)
- Short activity window with many transactions
- Receive-only / funnel accounts (many senders, no outflow)
- High inflow with low outflow
- Rapid drain (moves ~85–105% of inflow at high velocity)
- Concentrated high-velocity inflow
- High transaction count (`> 30`)
- Amount spike (`max_amount > 2.5 × avg`)
- Large counterparty network (`> 20`)

These are deliberately simple so an investigator (and an auditor) can see exactly *why* a score
moved.

### 5. Graph Intelligence

`ml/graph_analysis.py` builds a **NetworkX `MultiDiGraph`** from every transaction (preserving
multiple edges) and a collapsed `DiGraph` for metrics.

**Why a graph?** Money laundering is a *structural* crime. A single account's features miss the
fact that it sits between many senders and many receivers, or participates in a layering chain or a
circular flow. The graph exposes exactly those patterns.

Computed signals:
- **Fan-in / fan-out** (unique counterparties) — min-max scaled.
- **Betweenness centrality** — identifies accounts that bridge groups ("intermediaries").
- **Transaction chains** — greedy, time-ordered walks (max 4 nodes, ≤180 min between hops,
  capped at 200) that approximate layering.
- **Cycles** — directed cycles of length 2–4, found via bounded adjacency search (capped at 500)
  to avoid combinatorial blow-up.
- **Weakly connected components** — overall connectivity.

`graph_score` (0–100) combines these, and `graph_reasons` explain each (e.g. *"Participates in a
3-account transaction chain (span 92 min) — possible layering."*). **PageRank is computed for
diagnostics but is not scored**, because on this dataset it correlated with degree and did not
improve separation.

### 6. Risk Engine

`ml/risk.py` merges the three 0–100 signals and computes `final_score` plus a `risk_level`,
carrying every reason forward into a single `reasons` list.

> See [Risk Scoring](#risk-scoring) for the exact current weights and thresholds.

### 7. Investigator Console

A React + Vite single-page app (dark, investigator-focused — not a consumer banking UI) reads the
API and provides:
- **Dashboard** — totals, risk distribution, top-risk accounts.
- **Accounts** — search, sort, filter, paginate.
- **Account detail** — score breakdown, reasons, features, transactions, connected accounts.
- **Graph investigation** — interactive money-flow / network view with tracing.

## Risk Scoring

`final_score` is a weighted sum of the three normalized 0–100 signals, clipped to 0–100:

```
final_score = 0.4 · ml_score + 0.3 · rule_score + 0.3 · graph_score
```

| Signal | Weight | What it captures |
|--------|--------|------------------|
| **ML** — Isolation Forest | **40%** | Statistical anomaly vs peers (unsupervised) |
| **Behavioral rules** | **30%** | Transparent, auditable heuristics |
| **Graph intelligence** | **30%** | Structural / network patterns (chains, cycles, centrality) |

Risk tiers derived from `final_score`:

| Tier | Range |
|------|-------|
| **LOW** | 0–29 |
| **MEDIUM** | 30–59 |
| **HIGH** | 60–79 |
| **CRITICAL** | 80–100 |

These weights and thresholds are **demo / hackathon defaults** and have **not** been statistically
validated against real data or tuned with cost-sensitive analysis. They are easy to change in one
place (`ml/risk.py`).

> **Verification note (README audit).** The risk model above — `0.40 / 0.30 / 0.30` with a 4-tier scale
> including `CRITICAL` — is the scheme used consistently across the project's documentation, API
> examples, and test suites (`docs/API.md`, `docs/ML_EVALUATION.md`, `ml/test_phase2.py`,
> `backend/tests/api.test.js`). The on-disk `ml/risk.py` currently implements a *different* split —
> **`{ml: 0.80, rule: 0.15, graph: 0.05}`** with only **three** tiers (HIGH ≥ 75, MEDIUM 50–74,
> LOW < 50) and no `CRITICAL`. The database `risk_level` enum and the React UI already support
> `CRITICAL`, so no schema/migration change is needed to reconcile; aligning `ml/risk.py` with this
> documented design is recommended before any deployment.

## Explainability

Every flagged account carries a `reasons` array that combines:
- ML note (e.g. *"High anomaly score: 100.0/100."*),
- each triggered rule's reason, and
- each graph reason.

This reasoning trail is shown verbatim in the console's **"Why flagged?"** panel, so an
investigator always understands *which* signals contributed and can challenge or confirm them.

## Key Features

- Multi-signal scoring: unsupervised ML + rules + graph, with a single combined score.
- Fully explainable results (no black box — reasons are attached to every account).
- Interactive graph investigation with money-flow tracing between any two accounts.
- Deterministic, reproducible pipeline (seed 42) for demos and evaluation.
- Safe-by-default API (parameterized SQL, input validation, bounded depth/pagination, no stack
  traces leaked to clients).
- Honest evaluation included — recall/precision on synthetic labels are reported, not hidden.

## Investigator Workflow (Demo)

The numbers below follow the documented `0.4 / 0.3 / 0.3` weighting (see [Risk Scoring](#risk-scoring))
and match the project's `docs/DEMO_SCENARIO.md`.

1. **Dashboard** (`/`) — see the totals (425 accounts), the risk distribution, and the top-risk
   accounts from a single `GET /api/stats` call. Example top account: `C0073` — `86.53 CRITICAL`
   (high ML anomaly `89.57` + fan-in `27` + graph `89.02`); note the top account is a normal *hub*,
   not a synthetic mule — an honest illustration that anomaly ≠ fraud.
2. **Find a high-risk account** on the **Accounts** page (`/accounts`) — search by ID/name
   (`q=M0003`), sort by `ml_score`/`final_score`, and filter by `risk_level` (e.g. `CRITICAL`).
3. **Open the account** (`/accounts/M0003`) — view the ML / rules / graph breakdown and the
   `reasons` explaining the flag. Example: `M0003` — `HIGH 64.5`, with
   `ml_score 100`, `rule_score 45`, `graph_score 36.67`, and reasons such as *"High fan-in: 18 unique
   incoming counterparties"* and *"Participates in a 3-account transaction chain."*
4. **Inspect transactions** — toggle **Newest ↔ Oldest** (`order=asc|desc`) and page through the
   account's activity (18 transactions, all incoming from 18 distinct senders within ~2 hours).
5. **Inspect connected accounts** — see direct counterparties, direction (incoming/outgoing),
   volume, and first/last seen.
6. **Open graph investigation** (`/graph/M0010`) — explore the ego-network at depth 1–3, with nodes
   colored by risk and edges showing money flow (`source → target`); toggle depth and watch the
   bounded, deterministic layout.
7. **Trace money** — run `GET /api/graph/trace?from=M0021&to=C0139`; the path
   `M0021 → C0329 → C0139` is found and highlighted on the graph, with the intermediate transactions
   listed chronologically.
8. **Explain the score** — show how `ml_score`, `rule_score`, and `graph_score` combine, and stress
   that a high score means *"requires investigation,"* **not** *"confirmed fraud."*

The example accounts above (`M0003`, `M0010`, `M0021`, `C0139`, `C0329`) are real synthetic
accounts in the dataset; the `M0021 → C0139` trace is a real directed path.

## Technology Stack

| Layer | Technology | Why it was chosen |
|-------|-----------|------------------|
| Data generation & ML | **Python 3.11+** (verified on 3.14) | Mature data-science ecosystem (pandas, scikit-learn, NetworkX). |
| Anomaly detection | **scikit-learn** (`IsolationForest`, `StandardScaler`) | Reliable, well-understood unsupervised anomaly detection. |
| Graph analysis | **NetworkX** (`MultiDiGraph`) | Transaction relationships are naturally a graph; NetworkX provides centrality, chains, cycles, components. |
| Database | **PostgreSQL** | Financial transactions are structured relational data needing reliable querying, aggregation, and indexing. |
| DB driver (Python) | **psycopg v3 (binary)** | Modern, has wheels for current Python; avoids native build issues. |
| API | **Node.js + Express** | Lightweight REST layer to serve ML-generated results and transactions. |
| DB driver (Node) | **pg** | Standard PostgreSQL client for Node. |
| Frontend | **React 18 + Vite** | Fast dev server and build; Vite gives easy code-splitting for a heavy dashboard. |
| Graph UI | **React Flow** | Interactive, performant visualization of transaction networks and paths. |
| Charts | **Recharts** | Clean dashboard-level risk visualizations (pie/distribution). |
| Styling | **Tailwind CSS** | Rapid, consistent dark investigative UI. |
| Icons | **lucide-react** | Lightweight icon set for the console. |

## Why These Technologies?

- **Unsupervised ML first.** Because confirmed fraud labels are scarce, the core detector is
  unsupervised and label-free by design.
- **Rules + graph as guardrails/explainers.** They add transparency and catch structural patterns
  an account-level model alone would miss.
- **PostgreSQL as the system of record.** Scores and features are persisted so the API stays fast
  and the pipeline can be re-run without recomputing from scratch.
- **A thin API + a rich client.** Keeps heavy computation in Python/ML and delivers interactivity
  in the browser.

## API

Base URL: `http://localhost:4000`. All responses are JSON; collections include `pagination`.
Errors are `{ "error": "..." }` and never leak SQL, credentials, or stack traces.

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/health` | API + DB connectivity check. |
| GET | `/api/stats` | Aggregate: `total_accounts`, `risk_distribution`, `top_risk_accounts` (top 10). |
| GET | `/api/accounts` | List accounts with risk scores. Query: `q` (search ID/name), `sort`, `order`, `risk_level`, `limit`, `offset`. |
| GET | `/api/accounts/:id` | Full investigator summary: account, `risk`, and `features`. |
| GET | `/api/accounts/:id/transactions` | Paginated transactions where the account is sender/receiver. Query: `limit`, `offset`, `order` (`asc`/`desc`), `include_synthetic`. |
| GET | `/api/accounts/:id/connected` | Direct counterparties aggregated by direction with counts, totals, first/last seen. |
| GET | `/api/graph/:id` | Bounded ego-graph (nodes + collapsed edges). Query: `depth` (1–3, default 2). |
| GET | `/api/graph/trace` | Directed money-flow path (BFS) between two accounts. Query: `from`, `to`, `max_depth` (1–6, default 4). |

Validation details:
- `sort` whitelist: `risk`, `ml_score`, `rule_score`, `graph_score`, `account_id`, `final_score`
  (mapped to safe column expressions — never interpolated).
- `order` ∈ `asc|desc`; `risk_level` ∈ `LOW|MEDIUM|HIGH|CRITICAL`.
- `limit` 1–100, `offset` ≥ 0 (accounts/transactions); `depth` 1–3 (graph); `max_depth` 1–6 (trace).
- Search `q` is truncated to 50 chars and passed via **parameterized** `ILIKE '%' || $1 || '%'`.
- All queries use parameterized SQL (`$1`, `ANY($1)`).

Full request/response examples: see [`docs/API.md`](docs/API.md).

## Database

Schema: [`db/schema.sql`](db/schema.sql) (idempotent — safe to re-run).

| Table | Key columns | Notes |
|-------|-------------|-------|
| `accounts` | `id`, `name`, `type`, `created_at` | 425 rows. |
| `transactions` | `id`, `from_account`, `to_account`, `amount`, `timestamp`, `type`, `is_fraud_label` | 5,184 rows; `is_fraud_label` is evaluation-only. Indexed on from/to/timestamp. |
| `account_features` | 14 feature columns per account | Materialized from transactions by `ml/features.py`. |
| `risk_scores` | `ml_score`, `rule_score`, `graph_score`, `final_score`, `risk_level`, `reasons` | One row per account; indexed on `final_score` and `risk_level`. |
| `investigators` | `id`, `name`, `email`, `password_hash`, `role`, `created_at`, `updated_at` | Auth users; email unique (LOWER), bcrypt hash, role `investigator`/`analyst`/`admin`. |

## Authentication

MuleGuard now has **stateless JWT authentication** for the investigator console.

**Flow**
```
Login Page (/login) → POST /api/auth/login (bcrypt verify) → JWT (sub,email,role,iat,exp) + user
→ Frontend stores Bearer token (localStorage) + AuthContext
→ Protected routes & API requests (Authorization: Bearer <token>)
→ Express auth middleware verifies signature/exp + DB user lookup → allow/401
→ Logout clears client token → redirect /login
```

**Backend**
- `POST /api/auth/login` — validates email/password (400 if missing), bcrypt compare, generic `401 Invalid email or password` to avoid enumeration, returns `{ token, user }` without hash; `POST /api/auth/logout` is stateless (always 200, client must discard token); `GET /api/auth/me` is protected and returns canonical user.
- JWT: `jsonwebtoken`, secret from `JWT_SECRET` (≥32 chars, `requireJwtSecret()` fails safe), expiry `JWT_EXPIRES_IN` (default `8h`), payload only `{ sub, email, role, iat, exp }`.
- Middleware `auth` + `authorize(...roles)`: extracts `Bearer`, verifies, checks DB existence, attaches `req.user`; `401` for missing/malformed/expired/invalid, `403` for role. Uses parameterized queries throughout.
- Protected: `/api/stats`, `/api/accounts*`, `/api/graph*`. Public: `/api/health`, `/api/auth/login`, `/api/auth/logout`. CORS allows `Authorization` header.

**Frontend**
- `AuthContext` holds `{ token, user, authenticated, loading, login, logout }`; on mount validates via `GET /api/auth/me`; handles `401` centrally by clearing storage and redirecting to `/login` without loop.
- `ProtectedRoute` guards `/`, `/dashboard`, `/accounts`, `/accounts/:id`, `/graph/:id`; unauthenticated → `/login`; authenticated visiting `/login` → `/`.
- Central `api/client.js` attaches `Authorization: Bearer` from `localStorage` and handles `401` globally (dispatches `muleguard:unauthorized`, clears storage, redirects).
- `Login` page: MuleGuard branding, email/password, loading, validation, generic error, dev hint.
- `Layout` shows investigator name/role/email + logout (desktop + mobile); logout clears token and redirects.

**Token Storage Tradeoff**
- Chosen: `localStorage` + Bearer header (compatible with existing Vite proxy, no cookie parser, `credentials:false`, simple SPA). Documented tradeoff: vulnerable to XSS if script injection exists; MuleGuard mitigates by having no user-generated HTML / no `dangerouslySetInnerHTML` and short `8h` expiry. Future migration to `HttpOnly`, `Secure`, `SameSite=Strict` cookies with CSRF token is straightforward — add `cookie-parser`, set cookie on login, double-submit CSRF.

**Roles**
- Current: `investigator` (default). Extensible to `analyst`, `admin` via `CHECK` constraint and `authorize` middleware; no RBAC sprawl.

**Seed Dev Investigator**
```bash
# .env controls seed, never in prod without SEED_ALLOW_PRODUCTION=1
SEED_INVESTIGATOR_EMAIL=investigator@muleguard.local
SEED_INVESTIGATOR_PASSWORD=MuleGuard123!
npm run seed   # also seeds via auto-DDL idempotent
# or: node src/seedInvestigator.js
# reset: SEED_RESET_PASSWORD=1 npm run seed
# login: { "email": "investigator@muleguard.local", "password": "MuleGuard123!" }
```

Security: `bcryptjs` (12 rounds), parameterized SQL, input validation, generic login errors, no hash/jwt secret in repo, `JWT_SECRET` from env, `401` generic, CORS with `Authorization`, no stack leaks. See [docs/API.md](docs/API.md) for full auth endpoints.

## Project Structure

```
MuleGuard/
├── backend/                 # Express REST API
│   ├── src/
│   │   ├── app.js           # Express app, CORS, routers, error handling
│   │   ├── config.js        # env-driven config (JWT_SECRET, JWT_EXPIRES_IN)
│   │   ├── db.js            # pg connection pool
│   │   ├── routes/          # health, stats, accounts, graph, auth (login/me/logout)
│   │   ├── services/        # accountService, graphService, statsService, authService
│   │   ├── middleware/      # errorHandler, auth (JWT verify)
│   │   └── seedInvestigator.js # dev seed for investigator@muleguard.local
│   ├── tests/api.test.js    # API integration tests (now auth-aware)
│   ├── tests/auth.test.js   # 27 auth tests (login/JWT/protected/logout/security)
│   └── package.json
├── frontend/                # React + Vite investigator console
│   ├── src/
│   │   ├── api/             # API clients (accounts, graph, stats, auth) + Bearer interceptor
│   │   ├── components/      # RiskGauge, GraphView, tables, panels, badges, ProtectedRoute
│   │   ├── context/         # AuthContext (token/user/loading/authenticated)
│   │   ├── pages/           # Dashboard, Accounts, AccountDetail, GraphInvestigation, Login
│   │   ├── hooks/  utils/  App.jsx  main.jsx
│   │   └── vite.config.js   # manualChunks: reactflow / recharts / vendor
│   └── package.json
├── ml/                      # Python data + ML + graph + risk pipeline
│   ├── generate_data.py     # deterministic synthetic data (seed 42)
│   ├── load_data.py         # apply schema + load CSVs into PostgreSQL
│   ├── features.py          # 14-feature engineering
│   ├── model.py             # Isolation Forest (unsupervised)
│   ├── rules.py             # 10 explainable behavioral rules
│   ├── graph_analysis.py    # NetworkX MultiDiGraph intelligence
│   ├── risk.py              # weighted risk combination + reasons
│   ├── run_pipeline.py      # single-command pipeline + evaluation
│   ├── test_phase2.py       # ML/graph/pipeline tests
│   └── requirements.txt
├── db/schema.sql            # idempotent PostgreSQL schema
├── docs/                    # API.md, ML_EVALUATION.md, DEMO_CHECKLIST.md, DEMO_SCENARIO.md
├── data/                    # generated CSVs (synthetic/, raw/, processed/)
├── .env.example             # backend/database env template
├── frontend/.env.example    # VITE_API_URL template
└── README.md
```

> **Note:** `install.ps1` at the repo root is unrelated third-party scaffolding and is **not** part
> of MuleGuard's setup (see [Running Locally](#running-locally)).

## Installation

Prerequisites:
- **Python 3.11+** (project packages verified on 3.14).
- **Node.js 18+** (developed on 24.x) and npm.
- **PostgreSQL 15+** (developed on 18.x) with `psql` on PATH.
- Ports **4000** (backend) and **5173** (frontend) free.

1. Clone and set up environment files:
   ```bash
   git clone <repo-url>
   cd MuleGuard
   cp .env.example .env
   cp frontend/.env.example frontend/.env   # optional; dev uses Vite proxy
   ```
   `.env` needs at least:
   ```
   DATABASE_URL=postgresql://postgres:postgres@localhost:5432/muleguard
   BACKEND_PORT=4000
   FRONTEND_ORIGIN=http://localhost:5173
   JWT_SECRET=<strong-random-≥32-chars>  # generate: node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   JWT_EXPIRES_IN=8h
   ```
   See `.env.example` for `BCRYPT_ROUNDS` and seed vars. **Never commit `.env`** (gitignored); never hardcode secrets.

2. Install Python dependencies:
   ```bash
   pip install -r ml/requirements.txt
   ```
   (`psycopg[binary]`, `pandas`, `numpy`, `scikit-learn`, `networkx`, `python-dotenv`)

3. Install Node dependencies:
   ```bash
   cd backend && npm install
   cd ../frontend && npm install
   ```

## Running Locally

1. **Database**
   ```bash
   psql -U postgres -h localhost -d postgres -c "CREATE DATABASE muleguard;"
   ```

2. **Generate + load data** (deterministic, seed 42)
   ```bash
   python ml/generate_data.py     # writes data/synthetic/*.csv
   python ml/load_data.py          # applies schema + loads CSVs (idempotent) — also creates investigators table
   # or: psql -U postgres -d muleguard -f db/schema.sql  # idempotent
   ```

3. **Run the ML pipeline**
   ```bash
   python ml/run_pipeline.py      # features → ML → rules → graph → risk → PostgreSQL
   ```

4. **Seed dev investigator** (env-controlled, not hardcoded in startup)
   ```bash
   cd backend && npm run seed      # creates investigator@muleguard.local / MuleGuard123! (dev only)
   # customize via .env: SEED_INVESTIGATOR_EMAIL/PASSWORD/NAME/ROLE
   # in production set SEED_ALLOW_PRODUCTION=1 and explicit vars if you must seed
   ```

5. **Start the backend**
   ```bash
   cd backend && npm run dev       # http://localhost:4000/api/health → {status:"ok"} (public)
   # auth endpoints: POST /api/auth/login, GET /api/auth/me, POST /api/auth/logout
   ```

6. **Start the frontend**
   ```bash
   cd frontend && npm run dev      # http://localhost:5173/ → redirects to /login if unauthenticated
   # login with seeded investigator, then Dashboard/Accounts/Graph are gated by ProtectedRoute
   ```
   For a production build: `npm run build && npm run preview`.

## Deployment

MuleGuard is deployment-ready for **Vercel (frontend) + Render (backend + Postgres)** without Docker.

Full step-by-step including database initialization, Render/Vercel env vars, CORS, JWT, health checks and production verification: **see [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md)**.

Quick start:

```bash
# Backend on Render: Root backend, Build npm install, Start npm start, Health /api/health
# Env: DATABASE_URL (with sslmode=require), FRONTEND_ORIGIN=https://<vercel-app>, JWT_SECRET (≥32 chars), NODE_ENV=production
# Frontend on Vercel: Root frontend, Build npm run build, Output dist
# Env: VITE_API_URL=https://<render-api>/api   (public, set before build)
```

Local still works via `vite proxy /api → http://localhost:4000` and `DATABASE_URL` localhost without SSL.

## Testing

- **ML / pipeline tests** — `ml/test_phase2.py` contains 9 test functions covering graph
  construction (425 nodes / 5,184 edges), fan-in/out, chain and cycle detection, graph-score
  bounds, risk-weight sanity, end-to-end pipeline persistence, and label-hygiene (confirming
  `is_fraud_label` is never used as a feature).
  ```bash
  python ml/test_phase2.py
  ```
- **Auth tests** — `backend/tests/auth.test.js` is a **27-case** suite covering login (valid/invalid/unknown/missing/format, case-insensitive), JWT (valid/missing/invalid/malformed/expired), protected APIs (unauth 401 vs auth 200 for stats/accounts/transactions/graph/trace), logout (stateless, client-side discard), and security (bcrypt hash, no hash leak, minimal JWT payload, no hardcoded `JWT_SECRET`, generic errors):
  ```bash
  node backend/tests/auth.test.js
  ```
- **API tests** — `backend/tests/api.test.js` is now **auth-aware** (40 cases, up from 35): logs in as `investigator@muleguard.local` to obtain JWT, then covers health (public), `GET /api/auth/me`, unauth `401` for protected endpoints, plus all prior stats/account/transactions/connected/graph/trace/search/boundary cases with `Authorization: Bearer`:
  ```bash
  node backend/tests/api.test.js
  ```
- **Frontend build** — `npm run build` (in `frontend/`) produces a code-split bundle
  (React Flow and Recharts are split into their own chunks via `manualChunks`).

> **Test status note.** Both test suites assert the **documented** risk model (`0.40 / 0.30 / 0.30`
> with the 4-tier `CRITICAL` scale — see [Risk Scoring](#risk-scoring)). Because the on-disk
> `ml/risk.py` currently implements a different split (`0.80 / 0.15 / 0.05`, 3 tiers), the ML suite's
> `test_risk_weights` and the API suite's `CRITICAL` assertions will not pass until `risk.py` is
> reconciled with the documented design. No end-to-end / Playwright tests are included.

## Evaluation

The pipeline prints post-hoc diagnostics against the synthetic `is_fraud_label` (which is **never**
used in training). Key honest findings (see [`docs/ML_EVALUATION.md`](docs/ML_EVALUATION.md)):

- **ML alone separates well:** the top-5 most anomalous accounts are synthetic mules
  (`M0003, M0004, M0001, M0005, M0002`).
- **Synthetic mule recall@25 ≈ 20% / precision@25 ≈ 20%** under the combined score. This is *not*
  a production accuracy figure — it is an honest signal that rule+graph weighting on this synthetic
  graph also boosts normal high-degree "hub" accounts (e.g. a top-scoring account is a normal hub,
  not a mule).
- **`final_score` ≠ fraud.** High scores indicate behavior that requires investigation.

The full evaluation is preserved and unvarnished in `docs/ML_EVALUATION.md`.

## Limitations

- **Synthetic data only.** The dataset is generated (`seed 42`); it is **not** real-world banking
  data and is not calibrated to production traffic.
- **No production validation.** Weights and rule thresholds are demo defaults, not tuned against
  real outcomes or cost-based analysis.
- **Low recall on synthetic mules (~20%@25).** The graph signal in particular adds noise (2-cycles
  are ubiquitous in dense random traffic; greedy chains may miss optimal layering).
- **No labels in training** — by design — but this also means there is no supervised performance
  claim anywhere.
- **No deployment pipeline** (auth is local JWT, no refresh/rotation/audit log yet).
- **Risk engine inconsistency** (see [Risk Scoring](#risk-scoring)): code, docs, and tests disagree
  on the weight split and the `CRITICAL` tier.

## Future Improvements

- Tune weights/thresholds with real labels and cost-sensitive learning.
- Ingest real or PaySim-style data; add temporal/amount-filtered graph features to reduce hub
  false positives.
- Harden auth further: refresh tokens/rotation, HttpOnly `Secure`/`SameSite` cookies + CSRF, audit logging, rate-limiting on login, and `admin`/`analyst` RBAC using existing `authorize` middleware and `role` column.
- Real-time / streaming scoring instead of batch pipeline.
- Richer graph features (community detection, amount-weighted paths) and better cycle/chaining.
- End-to-end (Playwright) tests and CI.

## Demo

A step-by-step judge-facing script lives in [`docs/DEMO_CHECKLIST.md`](docs/DEMO_CHECKLIST.md) and
an investigator narrative in [`docs/DEMO_SCENARIO.md`](docs/DEMO_SCENARIO.md). The quick path is the
[Investigator Workflow](#investigator-workflow-demo) above: Dashboard → Accounts → Account detail →
transactions/connected → Graph → Trace, always emphasizing *"requires investigation, not proof of
fraud."*

## Hackathon

MuleGuard was built as a **hackathon MVP** to demonstrate a defensible, explainable approach to
mule-account triage: unsupervised detection where labels are unavailable, transparent rules for
auditability, graph intelligence for structural patterns, and a console that assists — rather than
replaces — a human investigator.

## Team

Built by the MuleGuard team. (Add contributor names here.)

## License

Hackathon MVP — provided as-is for demonstration. Now includes JWT authentication (stateless, bcrypt, role-extensible) but still uses synthetic data only — no real financial data, no deployment included.
