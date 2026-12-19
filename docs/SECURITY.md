# Security controls

MapleTrust is built to a reasonable production-style security baseline. It contains **no
intentionally vulnerable functionality, hidden backdoors or simulated findings**, and its
behaviour does not depend on who or what is sending requests. Whatever an assessment tool
reports is a genuine result for this codebase.

## Authentication

| Control | Implementation |
|---|---|
| Password storage | Argon2id (`argon2-cffi` defaults); plaintext is never stored or logged |
| Password policy | At least 12 characters, 3 of 4 character classes, must not contain the email's local part, must differ from the current password |
| Generic errors | One message for unknown user, wrong password, locked or suspended accounts |
| Lockout | 5 consecutive failures lock the account for 15 minutes; administrators can unlock |
| Portal separation | Customers sign in at `/api/v1/auth/login`, administrators at `/api/v1/auth/admin/login`; each rejects the other role |
| Login rate limit | `RATE_LIMIT_LOGIN` per client IP (default 10/minute) |
| Credentials | Generated locally by `make setup`; none are committed or hard-coded |

## Sessions

* Opaque random tokens (`secrets.token_urlsafe`) are stored server-side as SHA-256 hashes.
* Cookie `mt_session`: `HttpOnly`, `SameSite=Strict`, `Path=/`, and `Secure` when `COOKIE_SECURE=true`.
* Idle timeout is 15 minutes for customers and 10 for administrators. The absolute lifetime is
  8 hours. Expired sessions are swept every 30 seconds.
* Logout, password change, suspension and administrator actions revoke sessions server-side.
* **CSRF:** every state-changing request needs the `X-CSRF-Token` header. Its value must match
  the `mt_csrf` cookie and the hash bound to the session (double-submit plus server binding).

## Authorisation

* Role-based access through FastAPI dependencies (`require_customer`, `require_admin`).
* Object-level checks on every customer resource. A resource owned by another customer returns
  `404`, the same as one that does not exist, and is recorded as an `authz.denied` event.
* Money can only leave accounts the caller owns. Frozen accounts and suspended customers are
  blocked from moving money.
* Administrative actions (suspend, freeze, unlock, ticket replies, viewing customer details)
  are written to the audit log with the actor, target and reason.

## Input and output handling

* Pydantic schemas validate every request. Unknown fields are rejected (`extra="forbid"`),
  amounts are bounded positive decimals with two places, and string lengths are limited.
* SQLAlchemy builds every query with bound parameters.
* React escapes all rendered text. The SPA has a strict Content-Security-Policy with no inline
  scripts.
* CSV exports neutralise spreadsheet formulas (leading `= + - @`).
* Errors use a consistent JSON envelope. Unexpected exceptions return a generic `500` with the
  correlation ID; stack traces never reach the client.

## HTTP hardening

* API: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, a restrictive CSP,
  `Referrer-Policy: no-referrer` and `Cache-Control: no-store`.
* nginx: CSP, `Permissions-Policy`, `Cross-Origin-Opener-Policy` and `server_tokens off`.
* CORS allows only the configured origins (`CORS_ALLOWED_ORIGINS`), with credentials.
* Global per-IP API rate limit (`RATE_LIMIT_API`) and a public-form limit
  (`RATE_LIMIT_PUBLIC_FORMS`). Throttled requests get `429` with `Retry-After`.

## Logging and privacy

* Logs and telemetry never contain request bodies, query strings, headers, cookies, tokens or
  passwords.
* Paths are sanitised: identifiers become `{id}` or `{n}`, the query string is dropped and
  length is capped.
* Email addresses in events are masked (`a***@example.com`), and attribute maps are scrubbed of
  sensitive keys.
* These rules are checked by `tests/test_observability.py::test_secrets_never_reach_telemetry_or_logs`.

## Container and network isolation

* Ports bind to `127.0.0.1` by default (`BIND_ADDRESS`).
* The API and database sit on Docker `internal` networks with no internet route. Only nginx is
  published.
* Containers run as non-root with `read_only` root filesystems, `tmpfs` for `/tmp`,
  `cap_drop: [ALL]` and `no-new-privileges`. None mounts the Docker socket.
* PostgreSQL is never published to the host.

## Known limitations (by design for a demo)

* TLS is not terminated by the stack; put a TLS proxy in front and set `COOKIE_SECURE=true` if needed.
* Rate-limit counters and telemetry are in memory and reset when the API restarts.
* There is no multi-factor authentication. The profile's "security preferences" are stored
  preferences only.
* The two demo customers share one generated password, and so do the two administrators.
