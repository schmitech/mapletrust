# Troubleshooting

## Diagnostics

```bash
make status                                 # container health + HTTP checks
make logs                                   # structured JSON logs (api, web, observability)
docker compose ps                           # project containers only
docker compose logs api --tail=200          # backend startup, migrations, seeding
```

## Common problems

| Symptom | Cause / fix |
|---|---|
| `.env not found` or `make` complains about it | Run `make setup` |
| `Cannot connect to the Docker daemon` | Start Docker (`sudo systemctl start docker` on Linux, or Docker Desktop) |
| `port is already allocated` on 8080/3001 | Another service uses the port. Change `WEB_PORT` / `OBSERVABILITY_PORT` in `.env`, then `make start` |
| `make demo` waits, then reports an unhealthy `api` | `docker compose logs api`: usually the database is still initialising on first start. Rerun `make start` |
| Sign-in says "The email or password is incorrect." with the right password | The password in `.env` changed after seeding? Demo passwords are applied at seed time, so run `make reset`. Also check for lockout (5 failures → 15 min) |
| `Too many requests` (429) | Rate limits are working. Wait a minute or run `make reset` (clears in-memory counters) |
| Signed out unexpectedly | Idle timeout: 15 min customers, 10 min admins. Sessions also end on `make reset` and when an admin suspends the customer |
| A `POST` returns 403 `csrf_token_invalid` | Sign in again. In Swagger UI, sign in via the web app first in the same browser |
| Dashboard on :3001 shows "session ended" | The presenter session lives in API memory; it resets when the API restarts |
| Statement preview is blank | Some browsers block inline PDFs in frames. Use **Download PDF** |
| Build fails pulling images or packages | The first build needs internet access; later runs are offline |

## Running on an instabox / lab VM

* **Reaching the app from another host:** set `BIND_ADDRESS=0.0.0.0` (or the VM's private IP)
  and `CORS_ALLOWED_ORIGINS=http://<vm-address>:8080` in `.env`, then run `make start`.
  Same-origin browsing doesn't need the CORS change, but cross-origin API clients do.
* **Cookies over plain HTTP:** keep `COOKIE_SECURE=false` unless the application is behind
  HTTPS. With `true`, browsers drop the session cookie on `http://` and sign-in appears to do
  nothing.
* **Observability port:** don't expose 3001 to the assessment network. Either bind everything
  to the private interface and firewall 3001, or keep `BIND_ADDRESS=127.0.0.1` and use an SSH
  tunnel for the dashboard. A tunnel only reaches the app from the VM itself, so ARTEX must then
  run on the VM.
* **Low memory (< 2 GB):** builds may fail. Build once with more memory, or close other workloads.
* **Clock skew:** session expiry and statement dates use the VM clock. Keep NTP enabled.

## Resetting and cleaning up

```bash
make reset   # restore the original dataset (keeps images, .env)
make clean   # remove this project's containers, networks, volumes and images (keeps .env)
```

Both commands affect only the Compose project `mapletrust` and its `mapletrust-*` images. They
never touch other containers, volumes or images on the host.
