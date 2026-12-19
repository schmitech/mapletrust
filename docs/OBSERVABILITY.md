# Live observability dashboard

`http://localhost:3001` is a **presenter-only** view of what the application is really doing
while an assessment runs. It is a separate site on its own port. It is never linked from the
banking application, which does not serve its API either.

## Access

* Sign in with the presenter password (`make credentials`, from `OBSERVABILITY_PASSWORD`).
* The session cookie is HttpOnly and SameSite=Strict, lasts `OBSERVABILITY_SESSION_MINUTES`
  (default 240) and is held in memory, so it ends when the API restarts. Login attempts are rate
  limited, and the password is compared in constant time.
* For a remote VM, reach the dashboard through an SSH tunnel
  (`ssh -L 3001:127.0.0.1:3001 <vm>`) rather than exposing it to the assessment network.

## Where the data comes from

The data has no simulated, hard-coded or pre-loaded values, and nothing in it identifies a tool.
Every number is computed from requests that the API actually processed and events it actually
emitted.

* **Request records:** the ASGI middleware writes one record per API request after the response
  is sent. A record holds the time, method, sanitised path, status, duration, role (or
  unauthenticated), module, and correlation ID. Static assets served directly by nginx are not
  counted.
* **Events:** emitted by the code paths where they happen:

| Category | Event types |
|---|---|
| Authentication | `auth.login_attempt`, `auth.login_succeeded`, `auth.login_failed`, `auth.account_locked`, `auth.logout`, `auth.password_changed`, `auth.password_change_failed` |
| Sessions | `session.created`, `session.expired` |
| Authorisation | `authz.denied` (wrong role, missing CSRF, another customer's resource) |
| Validation | `validation.failed` (field names only, never values) |
| Rate limiting | `rate_limit.exceeded` |
| Exceptions | `app.exception` (exception type only, never message or stack) |
| Administration | `admin.action` |
| Business | `business.transfer_completed`, `business.payment_created`, `business.payments_processed`, `business.contact_received` |

Data is kept in bounded in-memory ring buffers (`OBSERVABILITY_BUFFER_SIZE`, default 2,000 of
each), with counters since API start. `make reset` restarts the API, which clears them.

## Metrics

| Tile | Definition |
|---|---|
| Total requests | API requests since start |
| Requests / sec | Requests in the last 10 seconds ÷ 10 |
| Successful | Status < 400 |
| Client errors (4xx) / Server errors (5xx) | By status class |
| Avg response / P95 response | Mean since start; 95th percentile over the last 5 minutes |
| Active sessions | Unexpired, unrevoked sessions in the database |
| Auth successes / failures | Successful / failed sign-ins |
| Authorisation denials | `authz.denied` events |
| Rate-limit events | Requests answered with 429 |

The charts show request activity by status class, latency (average and P95), events per 5
seconds, HTTP status distribution and the most accessed modules. The request table and events
feed can be filtered, paused, cleared (view only) and exported as CSV or JSON.

## Transport

* `GET /obs/api/snapshot`: current metrics, series and recent records.
* `GET /obs/api/stream`: Server-Sent Events. An `update` event each second carries new
  records since the client's last sequence numbers, plus fresh metrics. The client reconnects
  with backoff, and returns to the login screen if its session has ended.
* `GET /obs/api/export?kind=requests|events&fmt=csv|json`.

## Privacy guarantees

The data never contains passwords, tokens, cookies, CSRF values, request or response bodies,
query strings, or headers. Paths are sanitised, and email addresses in events are masked. An
automated test (`test_secrets_never_reach_telemetry_or_logs`) sends secrets through every
channel and asserts that none of them appears in telemetry or logs.
