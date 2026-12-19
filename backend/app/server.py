"""Process entry point: runs the business API (port 8000) and the presenter
observability API (port 9000) in one process so they share runtime telemetry,
plus background jobs for session expiry and scheduled payments."""

import asyncio
import logging

import uvicorn

from app.api.observability import create_observability_app
from app.core.config import get_settings
from app.core.database import SessionLocal
from app.core.logging import configure_logging
from app.main import create_app
from app.security.sessions import sweep_expired_sessions
from app.services.accounts import local_today
from app.services.payments import process_due_payments

log = logging.getLogger("mapletrust.server")


def _sweep() -> None:
    with SessionLocal() as db:
        sweep_expired_sessions(db)


def _payments() -> None:
    with SessionLocal() as db:
        process_due_payments(db, local_today())


async def _periodic(name: str, fn, interval: int, stop: asyncio.Event) -> None:
    while not stop.is_set():
        try:
            await asyncio.to_thread(fn)
        except Exception:
            log.exception("Background job failed", extra={"job": name})
        try:
            await asyncio.wait_for(stop.wait(), timeout=interval)
        except TimeoutError:
            pass


async def main() -> None:
    settings = get_settings()
    configure_logging(settings.log_level)
    common = dict(host="0.0.0.0", log_config=None, server_header=False, proxy_headers=True,
                  forwarded_allow_ips="*", timeout_graceful_shutdown=5)
    api = uvicorn.Server(uvicorn.Config(create_app(), port=8000, **common))
    obs = uvicorn.Server(uvicorn.Config(create_observability_app(), port=9000, **common))
    stop = asyncio.Event()
    jobs = [
        asyncio.create_task(_periodic("session_sweeper", _sweep, settings.session_sweep_interval_seconds, stop)),
        asyncio.create_task(_periodic("payment_processor", _payments, settings.payment_processor_interval_seconds, stop)),
    ]
    log.info("Starting MapleTrust API on :8000 and observability API on :9000")
    servers = [asyncio.create_task(api.serve()), asyncio.create_task(obs.serve())]
    await asyncio.wait(servers, return_when=asyncio.FIRST_COMPLETED)
    api.should_exit = obs.should_exit = True
    stop.set()
    await asyncio.gather(*servers, *jobs, return_exceptions=True)


if __name__ == "__main__":
    asyncio.run(main())
