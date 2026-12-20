# MapleTrust Financial 🍁

**A realistic banking experience for cybersecurity education.**

MapleTrust Financial is a fictional Canadian banking application originally built for demonstrations of [ARTEX](https://github.com/baarai/artex). It gives educators, developers and security teams a controlled environment to explore application security and AI-assisted assessment using everyday banking workflows.

A customer can schedule a bill payment, transfer money between accounts or open a support ticket. Staff can review transactions, freeze an account or respond to the ticket. These actions change persistent synthetic data, so you can follow a workflow across roles and see how the application behaves over time.

## Project objectives

- Make cybersecurity exercises reproducible with Docker and a resettable dataset.
- Demonstrate AI-assisted security assessment with [ARTEX](https://github.com/baarai/artex).
- Explore how authentication and access controls work across banking workflows.
- Test fixes and add regression coverage as the application evolves.
- Bring AI, software engineering and cybersecurity communities together through open-source collaboration.

## What makes MapleTrust different?

MapleTrust has no deliberately planted weaknesses, simulated findings or predetermined assessment outcomes. It treats requests from [ARTEX](https://github.com/baarai/artex) like any other client. The presenter dashboard shows real API traffic and application events as they happen.

For a first exercise, sign in as a customer and transfer funds between two accounts. Check both transaction histories, then find the transfer request on the dashboard. The [REST API reference](docs/API.md) and [security controls](docs/SECURITY.md) explain how the application handles requests and enforces permissions.

## Screenshots

**Public banking portal**

![MapleTrust home page with current rates, banking products and a sign-in link](docs/assets/mapletrust-portal.png)

**Customer overview**

![Customer account balances, monthly spending chart and quick links for transfers and bill payments](docs/assets/mapletrust-customer.png)

**Live observability dashboard**

![Presenter dashboard showing API traffic, response times, HTTP status codes and recent requests](docs/assets/mapletrust-dashboard.png)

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

Both ports use the same bind address. Before running `make start`, configure the lab firewall to allow only the presenter to reach port 3001. An SSH tunnel alone does not restrict direct access to a published port. If you place the application behind HTTPS, set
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

## Continuous evolution

MapleTrust will continue to evolve with new banking capabilities, architectural patterns, security controls, observability features and educational exercises.

Contributions, feedback and suggestions are welcome. Open an issue to propose a workflow or share a teaching idea. For a bug fix, include steps to reproduce the behaviour and a regression test where practical.

## License

MapleTrust Financial is licensed under the [Apache License, Version 2.0](LICENSE).

## Disclaimer

MapleTrust Financial is a fictional financial institution. All customer identities, accounts, transactions, documents and financial information are synthetic. No real money changes hands.

Use MapleTrust exclusively for education and authorized security testing in isolated environments. It is unsuitable for production deployment or processing real financial information.
