"""Presenter-only observability application.

Served on a separate port that is reachable only through the dedicated
observability network/proxy. It exposes runtime telemetry recorded by the
business application; it never generates traffic or interprets findings.
"""

import asyncio
import csv
import io
import json
import time

from fastapi import Depends, FastAPI, Query, Request, Response
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import text

from app.api.errors import register_exception_handlers
from app.core.config import get_settings
from app.core.database import SessionLocal, engine
from app.core.errors import AppError
from app.security import rate_limit
from app.security.sessions import count_active_sessions
from app.security.tokens import constant_time_equals, new_token, token_digest
from app.services.telemetry import telemetry

COOKIE = "mt_obs"
_sessions: dict[str, float] = {}  # token digest -> expiry epoch


class PresenterLogin(BaseModel):
    password: str = Field(min_length=1, max_length=256)


def _active_sessions() -> int | None:
    try:
        with SessionLocal() as db:
            return count_active_sessions(db)
    except Exception:
        return None


def require_presenter(request: Request) -> None:
    token = request.cookies.get(COOKIE)
    if token:
        digest = token_digest(token)
        expiry = _sessions.get(digest)
        if expiry and expiry > time.time():
            return
        _sessions.pop(digest, None)
    raise AppError(401, "not_authenticated", "Presenter authentication required.")


def create_observability_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(title="MapleTrust Observability", docs_url=None, redoc_url=None, openapi_url=None)
    register_exception_handlers(app)

    @app.middleware("http")
    async def headers(request: Request, call_next):
        response = await call_next(request)
        response.headers["Cache-Control"] = "no-store"
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "no-referrer"
        return response

    @app.get("/livez", include_in_schema=False)
    def livez():
        try:
            with engine.connect() as conn:
                conn.execute(text("SELECT 1"))
            return {"status": "ok"}
        except Exception:
            return JSONResponse({"status": "database_unavailable"}, status_code=503)

    @app.post("/obs/api/login")
    def login(body: PresenterLogin, request: Request, response: Response):
        rate_limit.enforce("login", f"presenter:{request.client.host if request.client else 'unknown'}")
        expected = settings.observability_password.get_secret_value()
        if not expected:
            raise AppError(503, "not_configured", "OBSERVABILITY_PASSWORD is not configured.")
        if not constant_time_equals(body.password, expected):
            raise AppError(401, "invalid_credentials", "Incorrect presenter password.")
        token = new_token()
        _sessions[token_digest(token)] = time.time() + settings.observability_session_minutes * 60
        response.set_cookie(COOKIE, token, httponly=True, samesite="strict", secure=settings.cookie_secure, path="/")
        return {"authenticated": True}

    @app.post("/obs/api/logout")
    def logout(request: Request, response: Response):
        token = request.cookies.get(COOKIE)
        if token:
            _sessions.pop(token_digest(token), None)
        response.delete_cookie(COOKIE, path="/")
        return {"authenticated": False}

    @app.get("/obs/api/session", dependencies=[Depends(require_presenter)])
    def session():
        return {"authenticated": True}

    @app.get("/obs/api/snapshot", dependencies=[Depends(require_presenter)])
    async def snapshot():
        active = await run_in_threadpool(_active_sessions)
        return {
            "metrics": telemetry.metrics(active),
            "series": telemetry.timeseries(),
            "requests": telemetry.requests_since(0, 300),
            "events": telemetry.events_since(0, 300),
        }

    @app.get("/obs/api/stream", dependencies=[Depends(require_presenter)])
    async def stream(request: Request, after_request: int = Query(0, ge=0), after_event: int = Query(0, ge=0)):
        async def gen():
            req_cursor, evt_cursor, tick = after_request, after_event, 0
            active = await run_in_threadpool(_active_sessions)
            yield "retry: 2000\n\n"
            while not await request.is_disconnected():
                if tick % 3 == 0:
                    active = await run_in_threadpool(_active_sessions)
                reqs = telemetry.requests_since(req_cursor, 500)
                evts = telemetry.events_since(evt_cursor, 500)
                if reqs:
                    req_cursor = reqs[-1]["seq"]
                if evts:
                    evt_cursor = evts[-1]["seq"]
                payload = {
                    "metrics": telemetry.metrics(active),
                    "series": telemetry.timeseries() if tick % 2 == 0 else None,
                    "requests": reqs,
                    "events": evts,
                }
                yield f"event: update\ndata: {json.dumps(payload)}\n\n"
                tick += 1
                await asyncio.sleep(1)

        return StreamingResponse(gen(), media_type="text/event-stream",
                                 headers={"X-Accel-Buffering": "no", "Cache-Control": "no-store"})

    @app.get("/obs/api/export", dependencies=[Depends(require_presenter)])
    def export(kind: str = Query("requests", pattern="^(requests|events)$"),
               fmt: str = Query("csv", pattern="^(csv|json)$"),
               after_request: int = Query(0, ge=0), after_event: int = Query(0, ge=0)):
        rows = telemetry.requests_since(after_request, 100000) if kind == "requests" else telemetry.events_since(after_event, 100000)
        stamp = time.strftime("%Y%m%d-%H%M%S")
        if fmt == "json":
            body = json.dumps(rows, indent=2)
            media = "application/json"
        else:
            buf = io.StringIO()
            if kind == "requests":
                fields = ["timestamp", "method", "path", "status", "duration_ms", "correlation_id", "role", "module"]
            else:
                fields = ["timestamp", "type", "severity", "message", "correlation_id", "attributes"]
            w = csv.DictWriter(buf, fieldnames=fields, extrasaction="ignore")
            w.writeheader()
            for r in rows:
                w.writerow({**r, "attributes": json.dumps(r.get("attributes", {}))} if kind == "events" else r)
            body = buf.getvalue()
            media = "text/csv"
        return Response(body, media_type=media,
                        headers={"Content-Disposition": f'attachment; filename="mapletrust-{kind}-{stamp}.{fmt}"'})

    return app
