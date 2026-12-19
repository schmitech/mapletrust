# Architecture

## Components

```
               Presenter browser                         Browser / assessment tool
                      │ :3001                                     │ :8080
          ┌───────────▼────────────┐                 ┌────────────▼────────────┐
          │ observability (nginx)  │                 │ web (nginx)             │
          │ static dashboard       │                 │ React SPA + /docs-assets│
          └───────────┬────────────┘                 └────────────┬────────────┘
           network obs│(internal)                  network app    │(internal)
          ┌───────────▼───────────────────────────────────────────▼────────────┐
          │ api (one Python process)                                           │
          │  • business API  :8000  /api/v1, /docs, /openapi.json, /health     │
          │  • observability API :9000  /obs/api/* (presenter-authenticated)   │
          │  • shared in-memory TelemetryStore                                 │
          │  • background jobs: session sweeper, scheduled-payment processor   │
          └───────────────────────────────────┬────────────────────────────────┘
                                 network data │(internal)
                                  ┌───────────▼───────────┐
                                  │ db (PostgreSQL 17)    │
                                  └───────────────────────┘
```

* **web** serves the production build of the React app and proxies `/api/`, `/docs`,
  `/openapi.json` and `/health` to the business API. It adds `X-Request-ID`
  (nginx `$request_id`) and `X-Forwarded-For` to each proxied request.
* **api** runs two uvicorn servers in one process. The business application never serves
  `/obs/api/*`, and the observability application serves nothing else. Because they share a
  process, the dashboard reads the same in-memory telemetry that the middleware writes, with no
  extra infrastructure.
* **observability** serves the presenter dashboard and proxies `/obs/api/` to port 9000, with
  buffering disabled for the Server-Sent Events stream.
* **db** is reachable only from the API, on the internal `data` network.

`app`, `obs` and `data` are Docker `internal` networks, so the API and database have no route
to the internet. Only the two nginx containers join the `edge` network, which carries the
published ports.

## Technology

| Layer | Choice |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, React Router, Recharts, Lucide |
| Backend | Python 3.13, FastAPI, SQLAlchemy 2, Alembic, Pydantic 2, psycopg 3 |
| Auth | Server-side sessions in PostgreSQL, Argon2id password hashes |
| PDFs | ReportLab, generated on demand from ledger data |
| Rate limiting | `limits` moving-window, in memory |
| Tests | pytest + FastAPI TestClient; Playwright (Chromium) |
| Runtime | Docker Compose, nginx-unprivileged, non-root containers |

## Backend structure (`backend/app`)

| Package | Contents |
|---|---|
| `core/` | settings, database engine, JSON logging, correlation-ID context, error types |
| `models/` | SQLAlchemy models: identity, banking, public content |
| `security/` | password hashing and policy, tokens, sessions, CSRF, rate limiting, redaction, RBAC dependencies |
| `services/` | business logic: ledger, transfers, payments, statements, support, admin, telemetry, audit |
| `middleware/` | pure-ASGI request middleware: correlation ID, timing, security headers, global rate limit, telemetry, access log |
| `api/v1/` | REST routers (thin, delegating to services) |
| `api/observability.py` | presenter API: login, snapshot, SSE stream, export |
| `cli.py` | `wait-db`, `migrate`, `seed`, `reset`, `process-payments` |

### Money and the ledger

* Amounts are `NUMERIC(14,2)` and Python `Decimal`, and are serialised as strings.
* Every balance change is posted by `services/ledger.py`, which locks the affected accounts
  (`SELECT … FOR UPDATE`, ordered by id to avoid deadlocks). It writes a transaction with
  `balance_after` and updates the account in the same database transaction.
* Credit-card balances are stored as negative numbers (amount owed). Available credit is
  `limit + balance`.
* The seeded data reconciles exactly: each account's balance equals the sum of its
  transactions, and running balances have no breaks (checked in `tests/test_database.py`).

### Scheduled payments

A background job runs every `PAYMENT_PROCESSOR_INTERVAL_SECONDS`. It claims due payments with
`FOR UPDATE SKIP LOCKED`, posts them, and handles recurrence: a monthly payment posts a child
occurrence and moves to its next date. Insufficient funds mark the payment `failed` and send a
notification.

## Synthetic data

`database/seed/generate.py` builds the whole dataset from one `random.Random(SEED_VALUE)`,
replaying 12 months of activity chronologically through the same posting rules the application
uses. The dataset contains:

* 50 customers, 120 accounts and about 2,100 transactions
* about 108 statements, 30 support tickets, 25 payees, 50 scheduled payments and 100 notifications
* 2 administrators, plus branches, products and FAQs

Dates are relative to an anchor (today, or `SEED_ANCHOR_DATE`). With a fixed anchor, the same
seed produces an identical dataset, which `test_same_seed_same_dataset_different_seed_differs` checks by
fingerprinting the database.
Sign-in history and audit logs are never seeded; they only ever record real activity.

## Request lifecycle

1. nginx assigns `X-Request-ID` and proxies to the API.
2. The middleware adopts the ID if it is well-formed, otherwise generates one, and stores it in a
   context variable used by logging and telemetry.
3. The global per-IP rate limit is checked.
4. Routing, dependency-based authentication/authorisation and the service call run.
5. Security headers and `Cache-Control: no-store` are added.
6. The middleware records the request's sanitised path, status, duration, role and module in
   telemetry and writes one JSON access-log line.
