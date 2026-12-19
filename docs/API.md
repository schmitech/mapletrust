# API reference

The REST API lives under `/api/v1`. The live OpenAPI schema is at `/openapi.json`, with an
interactive Swagger UI at `/docs`. The UI is self-hosted and works offline; it sends the CSRF
header automatically after you sign in through the web app in the same browser.

## Conventions

| Topic | Convention |
|---|---|
| Format | JSON, UTF-8. Money is a decimal **string** with two places (`"125.50"`), in CAD |
| Authentication | Session cookie `mt_session` set by the login endpoints |
| CSRF | `POST`/`PUT`/`PATCH`/`DELETE` require `X-CSRF-Token` equal to the `mt_csrf` cookie |
| Correlation | Every response has `X-Request-ID`. A well-formed incoming `X-Request-ID` (8–64 chars of `[A-Za-z0-9._-]`) is reused |
| Pagination | `?page=1&page_size=25` (max 100) → `{"items", "page", "page_size", "total", "pages"}` |
| Errors | `{"error": {"code", "message", "details"}, "request_id"}` |
| Rate limiting | `429` with `Retry-After` |

Common status codes: `400` business rule, `401` not signed in, `403` wrong role or missing CSRF,
`404` not found **or not yours**, `409` state conflict, `422` validation (`details` lists
fields, never input values), `429` throttled.

## Endpoints

### Authentication — `/auth`
| Method | Path | Notes |
|---|---|---|
| POST | `/auth/login` | Customer sign-in `{email, password}` |
| POST | `/auth/admin/login` | Administrator sign-in |
| POST | `/auth/logout` | Revokes the session |
| GET | `/auth/session` | Current user, role and expiry |
| POST | `/auth/password` | `{current_password, new_password}`; revokes other sessions |

### Customer
| Method | Path | Notes |
|---|---|---|
| GET | `/customers/me/dashboard` | Totals, accounts, recent activity, monthly spending |
| GET | `/accounts`, `/accounts/{id}` | Customer's accounts |
| GET | `/accounts/{id}/transactions` | Filters: `start_date`, `end_date`, `q`, `category`, `direction`, `min_amount`, `max_amount` |
| GET | `/accounts/{id}/transactions/export` | CSV with the same filters |
| GET | `/transactions`, `/transactions/{id}` | All of the customer's transactions (`account_id` filter) |
| GET | `/transactions/categories`, `/transactions/spending` | Category list; monthly spending by category |
| POST / GET | `/transfers`, `/transfers/{id}` | Create a transfer between own accounts; history; receipt |
| GET | `/payees/directory` | Biller directory |
| GET / POST / PATCH / DELETE | `/payees`, `/payees/{id}` | Saved payees (nickname, account number) |
| GET / POST | `/payments` | `status` filter; pay now or schedule (`once`, `weekly`, `biweekly`, `monthly`) |
| GET / POST | `/payments/{id}`, `/payments/{id}/cancel` | Detail; cancel a scheduled payment |
| GET | `/documents`, `/documents/{id}` | Statements |
| GET | `/documents/{id}/download`, `/documents/{id}/preview` | PDF as attachment or inline |
| GET / PATCH | `/profile` | Contact details. Changing the email requires `current_password` |
| PUT | `/profile/communication-preferences`, `/profile/security-preferences` | Preferences |
| GET / POST | `/notifications`, `/notifications/{id}/read`, `/notifications/read-all` | |
| GET / POST | `/support/tickets`, `/support/tickets/{id}`, `/support/tickets/{id}/messages`, `/support/tickets/{id}/close` | |

### Administrator — `/admin`
| Method | Path | Notes |
|---|---|---|
| GET | `/admin/overview` | KPIs |
| GET | `/admin/customers`, `/admin/customers/{id}` | Search; detail (audited view) |
| PATCH | `/admin/customers/{id}/status` | `{status: active\|suspended, reason}`; suspension revokes sessions |
| POST | `/admin/customers/{id}/unlock` | Clear sign-in lockout |
| GET / PATCH | `/admin/accounts`, `/admin/accounts/{id}/status` | Freeze or unfreeze with a reason |
| GET | `/admin/transactions` | Monitoring filters incl. `min_amount`, dates, category, channel |
| GET / PATCH / POST | `/admin/support/tickets[...]` | Queue, status/priority/assignment, staff replies |
| GET | `/admin/activity`, `/admin/auth-events`, `/admin/audit-logs`, `/admin/contact-messages` | Oversight views |

### Public — `/public` (no authentication)
| Method | Path | Notes |
|---|---|---|
| GET | `/public/branches` | `province`, `q` |
| GET | `/public/products` | `category` |
| GET | `/public/faqs` | |
| GET | `/public/mortgage-calculator` | `price`, `down_payment`, `rate`, `amortization_years`, `frequency`; Canadian semi-annual compounding and mortgage default insurance |
| POST | `/public/contact` | Contact form, returns a reference (rate limited) |

### Operations
| Method | Path | Notes |
|---|---|---|
| GET | `/health` | `{"status": "ok", "database": "ok", ...}` |

## Example (curl)

```bash
B=http://localhost:8080
curl -s -c jar -H 'Content-Type: application/json' \
     -d '{"email":"alex.morgan@example.com","password":"<from make credentials>"}' \
     $B/api/v1/auth/login
CSRF=$(awk '$6=="mt_csrf"{print $7}' jar)
curl -s -b jar $B/api/v1/accounts
curl -s -b jar -H "X-CSRF-Token: $CSRF" -H 'Content-Type: application/json' \
     -d '{"from_account_id":"<id>","to_account_id":"<id>","amount":"25.00"}' \
     $B/api/v1/transfers
```
