# MapleTrust Financial — demonstration banking application

MapleTrust Financial is a **fictional** Canadian retail bank, built as a realistic and fully working
target application for demonstrating the ARTEX open-source vulnerability assessment tool. It's a
normal, professionally built web application: it contains **no deliberately introduced weaknesses**,
does not recognise or react to any particular assessment tool, and every value shown on its
observability dashboard comes from real runtime activity.

> All people, accounts, transactions and documents are synthetic. Email addresses use the reserved
> `example.com` / `mapletrust.example` domains. No real money exists or moves.

## Quick start

Prerequisites: Docker Engine with the Compose v2 plugin, GNU Make, `openssl` and `curl`.

```bash
make setup     # check prerequisites, create .env with locally generated credentials
make demo      # build, start, seed, health-check and print the URLs
make credentials
```

| Service | URL |
|---|---|
| Banking application | http://localhost:8080 |
| Backend API | http://localhost:8080/api/v1 |
| API documentation (Swagger UI) | http://localhost:8080/docs |
| Health check | http://localhost:8080/health |
| Live observability dashboard (presenter only) | http://localhost:3001 |

The first build needs internet access to pull base images and packages. After that the
environment runs fully offline: fonts, Swagger UI assets and all JavaScript are bundled locally.

## Demonstration accounts

`make setup` generates random passwords into `.env`, which is git-ignored. Run `make credentials`
to print them. There are no default or hard-coded passwords.

| Portal | Accounts |
|---|---|
| Customer (`/login`) | `alex.morgan@example.com`, `priya.shah@example.com` |
| Administrator (`/admin/login`) | `jordan.ellis@mapletrust.example`, `samira.chen@mapletrust.example` |
| Observability (`:3001`) | presenter password only |

The other 48 synthetic customers have unusable random passwords and exist as data only.

## Commands

| Command | Purpose |
|---|---|
| `make setup` | Check prerequisites; create `.env` with generated secrets (keeps an existing one) |
| `make build` | Build every image, including the test images |
| `make start` / `make stop` | Start or stop the environment (data is kept) |
| `make demo` | Build, start, initialise data if needed, verify health and print URLs |
| `make seed` | Seed the database if it's empty |
| `make reset` | Recreate the database and restore the original deterministic dataset |
| `make test` | Backend tests (`make test-api`) plus Playwright tests (`make test-e2e`) |
| `make logs` | Follow structured JSON logs |
| `make status` | Container health and HTTP availability |
| `make credentials` | Print the demonstration credentials |
| `make clean` | Remove only this project's containers, networks, volumes and images |

Every command operates only on the Compose project `mapletrust`.

## Running on a lab VM (e.g. instabox)

Ports are published on `127.0.0.1` by default. When the assessment tool runs on a **different host
on an isolated lab network**, edit `.env`:

```bash
BIND_ADDRESS=0.0.0.0                       # or the VM's private interface address
CORS_ALLOWED_ORIGINS=http://<vm-address>:8080
```

then `make start`. Keep the observability port (3001) reachable only by the presenter; with a
single bind address you can restrict it with the VM's firewall or an SSH tunnel
(`ssh -L 3001:127.0.0.1:3001 <vm>`). If you place the application behind HTTPS, set
`COOKIE_SECURE=true`. See [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) for VM specifics.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Security controls](docs/SECURITY.md)
- [API reference](docs/API.md)
- [Observability dashboard](docs/OBSERVABILITY.md)
- [Webinar demo guide](docs/DEMO-GUIDE.md)
- [Troubleshooting](docs/TROUBLESHOOTING.md)

## Repository layout

```
backend/          FastAPI application, Alembic migrations, pytest suite
database/seed/    Deterministic synthetic data generator
frontend/         React + TypeScript banking web application (customer + admin portals)
observability/    Presenter dashboard (React) served on port 3001
infrastructure/   nginx configuration
tests/e2e/        Playwright end-to-end tests
scripts/          setup and status helpers
docs/             Documentation
```
