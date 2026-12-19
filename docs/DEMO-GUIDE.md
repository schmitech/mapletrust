# Webinar demo guide

Designed for a 1920×1080 screen share with two windows: the assessment tool and target on
one side, and the presenter observability dashboard on the other.

## Before the webinar (T-1 day)

1. On the instabox VM: `git clone …`, `cd mapletrust`, then `make setup`.
2. If ARTEX runs on another machine, set `BIND_ADDRESS` and `CORS_ALLOWED_ORIGINS` in `.env`
   (see the README).
3. Run `make build`. This is the only step that needs internet access.
4. Run `make demo`, then `make test`, and confirm both test suites pass.
5. Run `make credentials` and keep the output somewhere private, **not** on the shared screen.
6. Run `make reset`.

## Ten minutes before going live

```bash
make reset      # pristine dataset, fresh telemetry and rate-limit counters
make status     # every line ✓
```

* Open the **observability dashboard** (`:3001`), sign in, and leave it on the presenter
  screen. Every tile should read zero, or close to it.
* In a separate browser profile, open the banking site at `/` and keep it ready.

## Suggested run of show (≈ 25 min)

| Time | What to show | Where |
|---|---|---|
| 0:00 | MapleTrust tour: home page, products, mortgage calculator | Banking site |
| 3:00 | Sign in as `alex.morgan@example.com`; show the dashboard, an account, a transfer and its receipt, a PDF statement | Banking site |
| 7:00 | Point out the live request rows, the login events and the active session count | Observability |
| 9:00 | Sign in at `/admin/login` as `jordan.ellis@mapletrust.example`; show customers, audit logs and the authentication history (real entries from the last few minutes) | Banking site |
| 12:00 | Show `/docs`, the API surface ARTEX will assess | Banking site |
| 13:00 | **Start the ARTEX assessment** against `http://<target>:8080` | ARTEX |
| 13:00–22:00 | Narrate the dashboard as it moves: request rate, the status mix (401/403/404/422 from probing), authorisation denials, validation failures, rate-limit events, latency | Observability |
| 22:00 | Review ARTEX's results next to the dashboard's exported CSV (correlation IDs line up with the API logs) | Both |
| 24:00 | `make reset` to show the environment restored in seconds | Terminal |

## Talking points

* The target is a realistic, conventionally hardened application, not a deliberately
  vulnerable training app. Whatever ARTEX finds or doesn't find is genuine.
* The application doesn't know or care what is assessing it; there is no tool-specific behaviour.
* The dashboard is fed purely by real runtime activity. Nothing in it is staged.
* Sensitive values (passwords, tokens, bodies, query strings) never appear on the dashboard,
  even under attack traffic.

## Useful moments

* **Rate limiting:** repeated failed logins raise `auth.login_failed`, then the account lockout
  (`auth.account_locked`), then `rate_limit.exceeded` (429).
  Unlock from the admin portal (customer, then **Unlock sign-in**), or run `make reset`.
* **Object-level authorisation:** requests for another customer's IDs return 404 and add to
  **Authorization denials**.
* **Correlation:** copy a correlation ID from the dashboard, then
  `make logs | grep <id>` to show the matching structured log line.

## If something goes wrong on air

| Symptom | Fix |
|---|---|
| Demo user locked out | Admin portal → customer → Unlock sign-in, or `make reset` |
| Dashboard shows "session ended" | The API restarted; sign in again |
| Anything else | `make reset` (≈ 20 s), then see [TROUBLESHOOTING.md](TROUBLESHOOTING.md) |
